"use client";
import LocalizedClient from "../../app/components/localization/client";
import { useInventoryLanguage } from "../../lib/inventory/language";
import { useState } from "react";
import type {
  InventoryRpc,
  WorkspaceSnapshot,
} from "../../lib/inventory/workspace.mjs";
import {
  readInventoryFile,
  saveInventoryFile,
} from "../../lib/inventory/files";

const templates: Record<string, string[]> = {
  asset: ["tag", "name", "category", "manufacturer", "model", "serial"],
  attach: ["parent_id", "child_id"],
  product: [
    "sku",
    "name",
    "category",
    "unit",
    "unit_scale",
    "tracks_lots",
    "barcode",
  ],
  location: ["code", "name"],
};
const aliases: Record<string, string[]> = {
  tag: ["etiqueta", "activo"],
  serial: ["serie", "numero de serie"],
  name: ["nombre", "nome", "nom"],
  category: ["categoria", "categorie"],
  manufacturer: ["fabricante", "fabricant"],
  unit: ["unidad", "unidade", "unite"],
  model: ["modelo", "modele"],
  code: ["codigo"],
  barcode: ["codigo de barras"],
};
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
type Entry = {
  row: number;
  error?: string;
  id: string;
  actor: string;
  action: string;
  kind: string;
  happened: string;
  reverses?: string;
  summary: {
    rows: number;
    accepted?: number;
    field?: string;
    format?: string;
    search?: string;
  };
};
export function InventoryExchange({
  rpc,
  org,
  snapshot,
  assets,
  refresh,
}: {
  rpc: InventoryRpc;
  org: string;
  snapshot: WorkspaceSnapshot;
  assets: boolean;
  refresh: () => void;
}) {
  const t = useInventoryLanguage();
  const loc = snapshot.location;
  const [kind, setKind] = useState(assets ? "asset" : "product"),
    [report, setReport] = useState(assets ? "assets" : "stock");
  const [headers, setHeaders] = useState<string[]>([]),
    [mapping, setMapping] = useState<number[]>([]);
  const [rows, setRows] = useState<string[][]>([]),
    [result, setResult] = useState<Entry[]>([]);
  const [history, setHistory] = useState<Entry[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [field, setField] = useState("");
  const [search, setSearch] = useState(""),
    [format, setFormat] = useState("xlsx");
  const cols = templates[kind];
  const options = (keys: string[]) =>
    keys.map((k) => (
      <option key={k} value={k}>
        {labels[k] ?? k}
      </option>
    ));
  const labels: Record<string, string> = {
    obsolescence: t("Obsolescencia"),
    stock_value: t("Existencias al último costo"),
    department: t("Departamento"),
    employee: t("ID empleado"),
    custodian_name: t("Responsable"),
    actor_id: t("ID operador"),
    kind: t("Tipo"),
    status: t("Estado"),
    valuation: t("Valorización"),
    value_history: t("Historial patrimonial"),
    obsolete: t("Vida útil agotada"),
    incidents: t("Daños y pérdidas"),
    asset: t("Activos"),
    attach: t("Accesorios"),
    product: t("Mercancías"),
    location: t("Almacenes"),
    assets: t("Activos"),
    stock: t("Existencias"),
    movements: t("Movimientos"),
    transfers: t("Transferencias"),
    purchases: t("Compras y costos"),
  };
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch {
      setMessage(
        t(
          "No se completó la operación. Revisa el archivo, permisos y conexión.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function call<T>(action: string, data: unknown) {
    const response = await rpc("inventory_exchange", {
      p_org: org,
      p_location: loc.id,
      p_scope: snapshot.scope.scope,
      p_action: action,
      p_kind: action === "export" ? report : kind,
      p_data: data,
    });
    if (response.error || !Array.isArray(response.data)) throw Error();
    return response.data as T[];
  }
  function mapColumns(map: number[]) {
    setMapping(map);
    setResult([]);
    setRows(source.map((row) => map.map((i) => row[i] ?? "")));
  }
  const [source, setSource] = useState<string[][]>([]);
  async function load(file: File) {
    const [head, ...body] = await readInventoryFile(file);
    const map = cols.map((c) =>
      head.findIndex((h) => [c, ...(aliases[c] ?? [])].includes(normalize(h))),
    );
    setHeaders(head);
    setSource(body);
    setMapping(map);
    setRows(body.map((row) => map.map((i) => row[i] ?? "")));
    setResult([]);
  }
  async function submit(action: string) {
    const selected = rows
      .map((_, index) => index)
      .filter((index) => action === "preview" || !result[index]?.error);
    const res = await call<Entry>(
      action,
      selected.map((index) =>
        Object.fromEntries(cols.map((c, i) => [c, rows[index][i].trim()])),
      ),
    );
    if (
      res.length !== selected.length ||
      res.some((entry, i) => entry.row !== i + 1)
    )
      throw Error();
    if (action === "preview") {
      setResult(res);
      return;
    }
    const accepted = new Set(
      res
        .filter((entry) => !entry.error)
        .map((entry) => selected[entry.row - 1]),
    );
    setRows(rows.filter((_, i) => !accepted.has(i)));
    setSource(source.filter((_, i) => !accepted.has(i)));
    setResult([]);
    setMessage(
      t("Importados") +
        ": " +
        accepted.size +
        " · " +
        t("Pendientes") +
        ": " +
        (rows.length - accepted.size),
    );
    refresh();
  }
  async function download() {
    const data = await call<Record<string, unknown>>("export", {
      format,
      search,
      field,
    });
    if (!data.length) {
      setMessage(t("Sin registros"));
      return;
    }
    const keys = Object.keys(data[0]);
    await saveInventoryFile(
      report + "-" + loc.id,
      format,
      keys,
      data.map((r) => keys.map((k) => String(r[k] ?? ""))),
    );
  }
  return (
    <LocalizedClient><details className="rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        {t("Importar y exportar")} · <span translate="no">{loc.name}</span>
      </summary>
      <fieldset
        disabled={busy}
        className="mt-3 min-w-0 space-y-3 [&_button]:rounded-lg [&_button]:border [&_button]:p-2 [&_input]:border [&_input]:p-2 [&_select]:p-2 [&_button:disabled]:opacity-50"
      >
        {loc.can_operate && (assets || snapshot.scope.can_setup) && (
          <>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label={t("Plantilla")}
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  setRows([]);
                  setResult([]);
                }}
              >
                {options([
                  ...(assets ? ["asset", "attach"] : []),
                  ...(snapshot.scope.can_setup ? ["product", "location"] : []),
                ])}
              </select>
              {["csv", "xlsx"].map((f) => (
                <button
                  key={f}
                  onClick={() =>
                    run(() => saveInventoryFile(kind, f, cols, []))
                  }
                >
                  {t("Plantilla")} {f}
                </button>
              ))}
              <input
                className="max-w-full"
                type="file"
                accept=".csv,.xlsx"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void run(() => load(file));
                }}
              />
            </div>
            <p>
              {t(
                "Hasta 500 filas, 5 MB. Usa el nombre exacto de la categoría. Cambiar el mapeo restaura las columnas del archivo.",
              )}
            </p>
            {rows.length > 0 && (
              <>
                <div className="max-h-96 overflow-auto">
                  <table>
                    <thead>
                      <tr>
                        <th>#</th>
                        {cols.map((c, i) => (
                          <th key={c}>
                            {c}
                            <select
                              aria-label={c}
                              value={mapping[i]}
                              onChange={(e) =>
                                mapColumns(
                                  mapping.map((m, j) =>
                                    i === j ? Number(e.target.value) : m,
                                  ),
                                )
                              }
                            >
                              <option value={-1}>—</option>
                              {headers.map((h, j) => (
                                <option value={j} key={j}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, i) => (
                        <tr key={i}>
                          <td>
                            {i + 1}{" "}
                            {result[i]?.error &&
                              (result[i].error === "duplicate"
                                ? t("Duplicado")
                                : result[i].error === "P0002"
                                  ? t("Categoría no encontrada")
                                  : result[i].error === "42501"
                                    ? t("Sin permiso")
                                    : t("Datos inválidos"))}
                          </td>
                          {row.map((v, j) => (
                            <td key={j}>
                              <input
                                aria-label={cols[j] + " " + (i + 1)}
                                value={v}
                                onChange={(e) => {
                                  setResult([]);
                                  setRows(
                                    rows.map((r, n) =>
                                      n === i
                                        ? r.map((s, m) =>
                                            m === j ? e.target.value : s,
                                          )
                                        : r,
                                    ),
                                  );
                                }}
                              />
                            </td>
                          ))}
                          <td>
                            <button
                              onClick={() => {
                                setRows(rows.filter((_, n) => n !== i));
                                setSource(source.filter((_, n) => n !== i));
                                setResult([]);
                              }}
                            >
                              {t("Excluir")}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button onClick={() => run(() => submit("preview"))}>
                  {t("Simular")}
                </button>
                <button
                  disabled={!result.some((e) => !e.error)}
                  onClick={() => run(() => submit("import"))}
                >
                  {t("Importar válidos")} (
                  {result.filter((e) => !e.error).length})
                </button>
              </>
            )}
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <select
            aria-label={t("Informe")}
            value={report}
            onChange={(e) => {
              setReport(e.target.value);
              setField("");
            }}
          >
            {options([
              ...(assets
                ? [
                    "assets",
                    ...(loc.can_approve ? ["incidents", "obsolescence"] : []),
                    ...(loc.can_view_cost
                      ? ["valuation", "value_history", "obsolete"]
                      : []),
                  ]
                : []),
              "stock",
              "movements",
              "transfers",
              ...(loc.can_view_cost ? ["purchases", "stock_value"] : []),
            ])}
          </select>
          <select
            aria-label={t("Campo")}
            value={field}
            onChange={(e) => setField(e.target.value)}
          >
            <option value="">{t("Todos los campos")}</option>
            {options(
              report === "assets"
                ? [
                    "custodian_name",
                    "status",
                    ...(loc.can_approve ? ["department", "employee"] : []),
                  ]
                : report === "movements"
                  ? ["sku", "actor_id", "kind"]
                  : report === "incidents"
                    ? ["kind", "status"]
                    : [
                          "stock",
                          "transfers",
                          "purchases",
                          "stock_value",
                        ].includes(report)
                      ? ["sku"]
                      : [],
            )}
          </select>
          <input
            placeholder={t("Filtrar por texto o responsable")}
            maxLength={100}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label={t("Formato")}
            value={format}
            onChange={(e) => setFormat(e.target.value)}
          >
            {options(["xlsx", "csv", "pdf"])}
          </select>
          <button onClick={() => run(download)}>{t("Exportar")}</button>
          <button
            onClick={() =>
              run(async () => {
                const log = await call<Entry>("history", {});
                setHistory(log);
                if (!log.length) setMessage(t("Sin registros"));
              })
            }
          >
            {t("Historial")}
          </button>
        </div>
        {history.map((h) => (
          <p className="break-words" key={h.id}>
            {new Date(h.happened).toLocaleString()} · <span translate="no">{h.actor}</span> ·{" "}
            {h.action === "export"
              ? t("Exportación")
              : h.action === "import"
                ? t("Importación")
                : t("Reversión")}{" "}
            · {labels[h.kind]} · {h.summary.rows} {h.summary.format}{" "}
            {h.summary.field && labels[h.summary.field]} {h.summary.search}{" "}
            {h.summary.accepted !== undefined &&
              " · " + t("Importados") + " " + h.summary.accepted}
            {h.action === "import" &&
              !!h.summary.accepted &&
              loc.can_operate &&
              loc.can_approve &&
              snapshot.scope.can_setup &&
              !history.some((x) => x.reverses === h.id) && (
                <button
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          "¿Revertir el lote? Los activos requerirán aprobación de baja.",
                        ),
                      )
                    )
                      void run(async () => {
                        await call("reverse", { id: h.id });
                        setHistory(await call<Entry>("history", {}));
                        refresh();
                      });
                  }}
                >
                  {t("Revertir")}
                </button>
              )}
          </p>
        ))}
      </fieldset>
      <p role="status">{busy ? t("Procesando…") : message}</p>
    </details></LocalizedClient>
  );
}
