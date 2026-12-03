import { MAX_ATTENDANCE_DOWNLOAD_BYTES } from "./attendance-archive.mjs";
import { toCsv } from "../crm-csv.ts";
import { persistAttendanceArchive } from "./attendance-archive-publication.mjs";
import { attendanceDetailPdf, attendanceXlsx } from "./enterprise-export.mjs";

const columns = [
  ["employeeName","Empleado"], ["employeeNumber","Número de empleado"], ["workDate","Fecha local"],
  ["effectiveStart","Entrada efectiva UTC"], ["effectiveEnd","Salida efectiva UTC"],
  ["workedMinutes","Minutos trabajados"], ["regularMinutes","Minutos ordinarios"],
  ["overtimeMinutes","Minutos extra calculados"], ["cardStatus","Estado de la tarjeta"],
  ["scheduledBranch","Sucursal del turno"], ["department","Departamento actual"], ["departmentAtDate","Departamento en la fecha"],
  ["entryPresence","Presencia de entrada"], ["verifiedBranch","Sucursal verificada de entrada"],
  ["entryCapturedAt","Entrada original UTC"], ["entryReceivedAt","Recepción de entrada UTC"],
  ["entryTimezone","Zona horaria de entrada"], ["exitCapturedAt","Salida original UTC"],
  ["exitReceivedAt","Recepción de salida UTC"], ["exitTimezone","Zona horaria de salida"],
];
const cardStatus = new Map([
  ["CALCULATED","Calculada"], ["NEEDS_REVIEW","Requiere revisión"], ["APPROVED","Aprobada"],
]);
const presenceStatus = new Map([
  ["VERIFIED","Verificada"], ["AMBIGUOUS","Entrada ambigua"], ["MISSING","Sin evidencia vinculada"],
]);
const provisionalStatus = new Map([
  ["PENDING","Provisional · pendiente de revisión"], ["CONFIRMED","Provisional · revisión confirmada"],
  ["DISPUTED","Provisional · revisión disputada"],
]);
const timestamps = new Set(["effectiveStart","effectiveEnd","entryCapturedAt","entryReceivedAt","exitCapturedAt","exitReceivedAt"]);
const headers = columns.map(([,label]) => label);
const pageSizes = new Map([["csv",1000],["xlsx",1000],["pdf",200]]);

function renderRow(record) {
  return columns.map(([key]) => {
    // Snapshots capturados antes del bloque 10 no traen el departamento en la fecha: se deja vacío.
    if (key === "departmentAtDate" && !Object.hasOwn(record,key)) return null;
    const value = record[key];
    if (!Object.hasOwn(record,key) || (value !== null && typeof value !== "string" && typeof value !== "number"))
      throw Error("ATTENDANCE_SNAPSHOT_INVALID_ROW");
    if (key === "cardStatus") return cardStatus.get(value) ?? value;
    if (key === "entryPresence") return value === "PROVISIONAL"
      ? provisionalStatus.get(record.presenceReview) ?? "Provisional"
      : presenceStatus.get(value) ?? value;
    return timestamps.has(key) && value !== null ? new Date(value).toISOString() : value;
  });
}

/** Internal adapter. Supply the committed snapshot count and an ordinal page reader scoped to its job. */
export async function exportAttendanceSnapshot({ format, expectedRows, readPage, store, metadata, brand }) {
  const pageSize = pageSizes.get(format);
  if (!pageSize || !Number.isSafeInteger(expectedRows) || expectedRows < 0 || expectedRows > 500000)
    throw Error("ATTENDANCE_SNAPSHOT_INVALID_SOURCE");

  async function* renderParts(data, firstRow) {
    const rows = [headers,...data];
    let bytes;
    if (format === "csv") bytes = Buffer.from(toCsv(rows));
    else if (format === "xlsx") bytes = attendanceXlsx(rows,{dateColumns:[2]});
    else {
      const totals = [5,6,7].map(column=>data.reduce((sum,row)=>sum+Number(row[column] ?? 0),0));
      const details = [
        "Registros " + firstRow + " a " + (firstRow + data.length - 1) + " de " + expectedRows,
        "Totales de esta parte (min): " + totals[0] + " trabajados, " + totals[1] + " ordinarios, " + totals[2] + " extra",
      ];
      if (metadata?.from && metadata?.to) details.unshift("Periodo: " + metadata.from + " a " + metadata.to);
      if (metadata?.generatedAt) details.push("Generado (UTC): " + metadata.generatedAt);
      bytes = await attendanceDetailPdf(rows,"Garciloga | Tarjetas de asistencia",details,{brand});
    }
    if (bytes.length <= MAX_ATTENDANCE_DOWNLOAD_BYTES) {
      yield {rowCount:data.length,bytes};
      return;
    }
    if (data.length === 1) throw Error("ATTENDANCE_REPORT_PART_TOO_LARGE");
    const middle = Math.floor(data.length / 2);
    yield* renderParts(data.slice(0,middle),firstRow);
    yield* renderParts(data.slice(middle),firstRow+middle);
  }

  async function* chunks() {
    let afterOrdinal = 0;
    while (afterOrdinal < expectedRows) {
      const limit = Math.min(pageSize, expectedRows - afterOrdinal);
      const page = await readPage(afterOrdinal, limit);
      if (!Array.isArray(page) || page.length !== limit) throw Error("ATTENDANCE_SNAPSHOT_INCOMPLETE");
      const rows = [headers];
      for (const {ordinal,row_data: record} of page) {
        if (ordinal !== afterOrdinal + 1) throw Error("ATTENDANCE_SNAPSHOT_ORDINAL_MISMATCH");
        if (!record || typeof record !== "object") throw Error("ATTENDANCE_SNAPSHOT_INVALID_ROW");
        rows.push(renderRow(record));
        afterOrdinal = ordinal;
      }
      yield* renderParts(rows.slice(1),afterOrdinal-limit+1);
    }
    const extra = await readPage(afterOrdinal, 1);
    if (!Array.isArray(extra) || extra.length !== 0) throw Error("ATTENDANCE_SNAPSHOT_TOTAL_MISMATCH");
  }

  return persistAttendanceArchive({format, expectedRows, chunks:chunks(), store, metadata});
}
