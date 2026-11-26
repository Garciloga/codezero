import { attendanceExportDigest } from "./enterprise-export.mjs";

const FORMATS = new Set(["csv", "xlsx", "pdf"]);
export const MAX_ATTENDANCE_DOWNLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_ARCHIVE_PART_BYTES = 8 * 1024 * 1024;

function positiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

export function attendanceArchivePart(format, part, firstRow, rowCount, bytes) {
  if (!FORMATS.has(format) || !positiveInteger(part) || !positiveInteger(firstRow) ||
      !positiveInteger(rowCount) || !positiveInteger(bytes.length) || bytes.length > MAX_ARCHIVE_PART_BYTES) {
    throw Error("ATTENDANCE_ARCHIVE_INVALID_PART");
  }
  return {
    part, filename: "asistencia-" + String(part).padStart(3, "0") + "." + format,
    firstRow, rowCount, bytes: bytes.length, sha256: attendanceExportDigest(bytes),
  };
}

function validateParts(format, parts, rowCount, totalBytes) {
  if (!FORMATS.has(format) || !Array.isArray(parts) ||
      !Number.isSafeInteger(rowCount) || rowCount < 0 ||
      !Number.isSafeInteger(totalBytes) || totalBytes < 0) {
    throw Error("ATTENDANCE_ARCHIVE_INVALID_MANIFEST");
  }
  let rows = 0;
  let bytes = 0;
  for (const [index, part] of parts.entries()) {
    const sequence = index + 1;
    if (!part || part.part !== sequence ||
        part.filename !== "asistencia-" + String(sequence).padStart(3, "0") + "." + format ||
        part.firstRow !== rows + 1 || !positiveInteger(part.rowCount) ||
        !positiveInteger(part.bytes) || part.bytes > MAX_ARCHIVE_PART_BYTES ||
        typeof part.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(part.sha256)) {
      throw Error("ATTENDANCE_ARCHIVE_INVALID_PART");
    }
    rows += part.rowCount;
    bytes += part.bytes;
  }
  if (rows !== rowCount || bytes !== totalBytes) throw Error("ATTENDANCE_ARCHIVE_TOTAL_MISMATCH");
}

/** expectedRows comes from the completed source selection, independently of how many rows were rendered. */
export function attendanceArchiveManifest(format, parts, expectedRows) {
  if (!Array.isArray(parts)) throw Error("ATTENDANCE_ARCHIVE_INVALID_MANIFEST");
  const totalBytes = parts.reduce((sum, part) => sum + (part?.bytes ?? 0), 0);
  validateParts(format, parts, expectedRows, totalBytes);
  return {version: 2, format, rowCount: expectedRows, totalBytes, parts};
}

export function readAttendanceArchiveManifest(manifestBytes, expectedDigest) {
  if (attendanceExportDigest(manifestBytes) !== expectedDigest) throw Error("ATTENDANCE_ARCHIVE_MANIFEST_HASH_MISMATCH");
  const manifest = JSON.parse(Buffer.from(manifestBytes).toString("utf8"));
  const legacy = manifest?.version === 1 && manifest.scope === "synthetic benchmark" && manifest.format === undefined;
  if (!legacy && manifest?.version !== 2) throw Error("ATTENDANCE_ARCHIVE_INVALID_MANIFEST");
  const format = legacy ? "xlsx" : manifest.format;
  validateParts(format, manifest.parts, manifest.rowCount, manifest.totalBytes);
  return {...manifest, format};
}

/** The caller supplies the digest stored separately at publication; each part is read once. */
export async function verifyAttendanceArchive(manifestBytes, expectedDigest, readPart) {
  const manifest = readAttendanceArchiveManifest(manifestBytes,expectedDigest);
  for (const part of manifest.parts) {
    const bytes = await readPart(part.filename, part.bytes);
    if (bytes.length !== part.bytes || attendanceExportDigest(bytes) !== part.sha256) {
      throw Error("ATTENDANCE_ARCHIVE_PART_HASH_MISMATCH");
    }
  }
  return manifest;
}
