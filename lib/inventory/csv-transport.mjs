/**
 * Transporte RPC para importación CSV y exportaciones auditadas.
 *
 * Sigue el patrón de `lib/inventory/transport.mjs` y `lib/inventory/settings.mjs`:
 * recibe un cliente RPC autenticado ya ligado (`rpc`), nunca credenciales;
 * el servidor revalida y autoriza todo. Los mensajes de error del servidor
 * no se exponen tal cual: se traducen a mensajes en español por código
 * Postgres (42501 permiso, 23514 regla de inventario, 22023 inválido/conflicto).
 *
 * Idempotencia: el cliente genera un `requestId` (UUID v4) por lote y lo
 * reutiliza en cada reintento. El servidor guarda el recibo en
 * `inventory_command_receipts` (mismo patrón que `inventory_submit`): un
 * reintento con el mismo `requestId` y el mismo contenido devuelve el
 * resultado guardado; con contenido distinto es un conflicto (22023).
 */

import { simulateCsvImport, normalizeCsvForHash, CSV_IMPORT_TEMPLATES } from "./csv-import.mjs";
import { validateExportFilters, sha256Hex } from "./csv-export.mjs";

const isId = (v) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const ERR = {
  "42501": "No tienes permiso para esta operación de inventario.",
  "23514": "La operación no cumple las reglas de inventario. Revisa existencias, lotes o permisos.",
  "22023": "Solicitud inválida o en conflicto con un envío anterior.",
};

export function newRequestId() {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  throw new Error("No se puede generar el identificador de solicitud.");
}

function failClosed(error) {
  return { ok: false, message: ERR[error?.code] ?? "No se pudo confirmar la operación. Reintenta sin cambiar los datos." };
}

export function createCsvImportTransport(rpc, organizationId) {
  if (typeof rpc !== "function" || !isId(organizationId)) throw new Error("Invalid CSV import transport");
  return {
    /**
     * Simulación completa: validación sintáctica en cliente y luego
     * validación contra el catálogo en servidor. Devuelve el resumen del
     * servidor (`batchId`, conteos, errores por fila, `canApply`).
     */
    async simulate({ template, csvText, requestId }) {
      if (!Object.prototype.hasOwnProperty.call(CSV_IMPORT_TEMPLATES, template)) {
        return { ok: false, message: "Plantilla de importación inválida." };
      }
      if (!isId(requestId)) return { ok: false, message: "Identificador de solicitud inválido." };
      let local;
      try {
        local = simulateCsvImport(csvText, template);
      } catch {
        return { ok: false, message: "No se pudo leer el archivo CSV." };
      }
      if (!local.canApply) {
        return { ok: true, dryRun: true, batchId: null, ...local, serverErrors: [] };
      }
      const contentHash = await sha256Hex(normalizeCsvForHash(csvText));
      const { data, error } = await rpc("inventory_csv_import_simulate", {
        p_org: organizationId, p_request: requestId, p_template: template,
        p_rows: local.validRows, p_content_hash: contentHash,
      });
      if (error) return failClosed(error);
      if (!data || typeof data.batch_id !== "string" || !isId(data.batch_id)
        || typeof data.can_apply !== "boolean" || !Array.isArray(data.errors)) {
        return { ok: false, message: "El servidor no confirmó la simulación." };
      }
      return {
        ok: true, dryRun: true, batchId: data.batch_id,
        template, totalRows: data.total_rows, validRows: local.validRows,
        errors: data.errors, errorCount: data.error_count ?? data.errors.length,
        canApply: data.can_apply,
      };
    },
    /** Aplica un lote ya simulado. Todo o nada: o se aplica completo o no se aplica nada. */
    async apply({ requestId }) {
      if (!isId(requestId)) return { ok: false, message: "Identificador de solicitud inválido." };
      const { data, error } = await rpc("inventory_csv_import_apply", {
        p_org: organizationId, p_request: requestId,
      });
      if (error) return failClosed(error);
      if (data?.ok !== true || typeof data.applied_rows !== "number") {
        return { ok: false, message: "El servidor no confirmó la importación." };
      }
      return { ok: true, appliedRows: data.applied_rows, batchId: data.batch_id ?? null };
    },
  };
}

export function createCsvExportTransport(rpc, organizationId) {
  if (typeof rpc !== "function" || !isId(organizationId)) throw new Error("Invalid CSV export transport");
  return {
    /**
     * Solicita una exportación auditada. El servidor construye el CSV,
     * calcula su hash, registra la exportación y devuelve el texto listo
     * para descargar. El cliente verifica el hash antes de ofrecer la descarga.
     */
    async requestExport(filtersInput) {
      let filters;
      try {
        filters = validateExportFilters(filtersInput);
      } catch {
        return { ok: false, message: "Filtros de exportación inválidos." };
      }
      const { data, error } = await rpc("inventory_export_request", {
        p_org: organizationId, p_scope: filters.scope, p_kind: filters.kind,
        p_filters: {
          location_id: filters.locationId, category_id: filters.categoryId,
          from: filters.from, to: filters.to,
        },
      });
      if (error) return failClosed(error);
      if (!data || typeof data.csv_text !== "string" || typeof data.file_hash !== "string"
        || typeof data.row_count !== "number" || typeof data.export_id !== "string") {
        return { ok: false, message: "El servidor no confirmó la exportación." };
      }
      const hashOk = await sha256Hex(data.csv_text).then((h) => h === data.file_hash).catch(() => false);
      if (!hashOk) return { ok: false, message: "El archivo recibido no coincide con su registro de auditoría." };
      return {
        ok: true, exportId: data.export_id, csvText: data.csv_text,
        fileHash: data.file_hash, fileName: data.file_name, rowCount: data.row_count,
        includeCosts: data.include_costs === true, rows: Array.isArray(data.rows) ? data.rows : [],
        generatedAt: data.generated_at ?? null,
      };
    },
    /** Historial paginado de exportaciones (patrón `inventory_settings_audit_page`). */
    async readExportAudit(after = null, limit = 50) {
      if (after !== null && !isId(after)) throw new Error("Consulta inválida.");
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new Error("Consulta inválida.");
      const { data, error } = await rpc("inventory_export_page", {
        p_org: organizationId, p_scope: "operations", p_after: after, p_limit: limit,
      });
      if (error) throw new Error(ERR[error.code] ?? "No se pudo consultar el historial de exportaciones.");
      if (!Array.isArray(data?.items) || data.items.length > limit
        || data.items.some((row) => !row || !isId(row.id))
        || (data.next_cursor !== null && (!isId(data.next_cursor) || data.items.at(-1)?.id !== data.next_cursor))) {
        throw new Error("Respuesta inválida.");
      }
      return { items: data.items, nextCursor: data.next_cursor };
    },
  };
}
