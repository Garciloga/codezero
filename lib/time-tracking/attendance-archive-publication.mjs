import { attendanceArchiveManifest, attendanceArchivePart, MAX_ARCHIVE_PART_BYTES } from "./attendance-archive.mjs";
import { attendanceExportDigest } from "./enterprise-export.mjs";

export const MAX_ARCHIVE_MANIFEST_BYTES = 2 * 1024 * 1024;
const MIME = Object.freeze({
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
});

export async function persistAttendanceArchive({ format, expectedRows, chunks, store, metadata = {} }) {
  if (!Object.hasOwn(MIME, format) || !Number.isSafeInteger(expectedRows) || expectedRows < 0)
    throw Error("ATTENDANCE_ARCHIVE_INVALID_SOURCE");
  const parts = [];
  let rows = 0;
  for await (const chunk of chunks) {
    const part = attendanceArchivePart(format, parts.length + 1, rows + 1, chunk.rowCount, chunk.bytes);
    rows += chunk.rowCount;
    if (rows > expectedRows) throw Error("ATTENDANCE_ARCHIVE_TOTAL_MISMATCH");
    await store.putVerified(part.filename, chunk.bytes, MIME[format], part.sha256);
    parts.push(part);
  }
  const manifest = {...metadata, ...attendanceArchiveManifest(format, parts, expectedRows)};
  const bytes = Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
  if (bytes.length > MAX_ARCHIVE_MANIFEST_BYTES) throw Error("ATTENDANCE_ARCHIVE_MANIFEST_TOO_LARGE");
  const manifestSha256 = attendanceExportDigest(bytes);
  await store.putVerified("manifest.json", bytes, "application/json", manifestSha256);
  return { manifest, manifestSha256, manifestBytes: bytes.length };
}

const BUCKET = "attendance-report-archives";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const FILENAME = /^(?:manifest\.json|asistencia-\d{3,}\.(?:csv|xlsx|pdf))$/;

/** Use from a server worker only. Publish the returned digest through the claimed job's lease. */
export async function createAttendanceArchiveStorage(admin, { organizationId, jobId, leaseId }) {
  if (![organizationId,jobId,leaseId].every(id=>typeof id==="string" && UUID.test(id)))
    throw Error("ATTENDANCE_ARCHIVE_INVALID_SCOPE");
  const {data:settings,error} = await admin.storage.getBucket(BUCKET);
  if (error || settings?.public !== false || !Number.isSafeInteger(settings.file_size_limit) ||
      settings.file_size_limit <= 0 || settings.file_size_limit > MAX_ARCHIVE_PART_BYTES)
    throw Error("ATTENDANCE_ARCHIVE_PRIVATE_STORAGE_UNAVAILABLE");
  const bucket = admin.storage.from(BUCKET);
  const prefix = organizationId + "/" + jobId + "/" + leaseId + "/";
  async function readPart(filename, maxBytes) {
    if (!FILENAME.test(filename) || !Number.isSafeInteger(maxBytes) || maxBytes <= 0 || maxBytes > MAX_ARCHIVE_PART_BYTES)
      throw Error("ATTENDANCE_ARCHIVE_INVALID_FILE");
    const {data,error} = await bucket.download(prefix + filename);
    if (error || !data || data.size !== maxBytes) throw Error("ATTENDANCE_ARCHIVE_READ_FAILED");
    return new Uint8Array(await data.arrayBuffer());
  }
  return {
    readPart,
    async putVerified(filename, bytes, contentType, expectedDigest) {
      if (!FILENAME.test(filename) || bytes.length < 1 || bytes.length > settings.file_size_limit)
        throw Error("ATTENDANCE_ARCHIVE_INVALID_FILE");
      // A failed upload response can mean an identical object already exists. Always verify by reading back.
      await bucket.upload(prefix + filename, bytes, {contentType,upsert:false,cacheControl:"0"}).catch(()=>null);
      const stored = await readPart(filename,bytes.length);
      if (attendanceExportDigest(stored) !== expectedDigest) throw Error("ATTENDANCE_ARCHIVE_PART_HASH_MISMATCH");
    },
  };
}
