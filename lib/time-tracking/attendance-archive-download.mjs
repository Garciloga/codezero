import { MAX_ATTENDANCE_DOWNLOAD_BYTES, readAttendanceArchiveManifest } from "./attendance-archive.mjs";
import { createAttendanceArchiveStorage, MAX_ARCHIVE_MANIFEST_BYTES } from "./attendance-archive-publication.mjs";
import { attendanceExportDigest } from "./enterprise-export.mjs";

const mime = new Map([
  ["csv","text/csv; charset=utf-8"],
  ["xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ["pdf","application/pdf"],
]);

export async function readAttendanceReportFile(admin, organizationId, jobId, result, partNumber) {
  if (!result || !Number.isSafeInteger(result.manifestBytes) || result.manifestBytes < 1 ||
      result.manifestBytes > MAX_ARCHIVE_MANIFEST_BYTES || !mime.has(result.format))
    throw Error("ATTENDANCE_ARCHIVE_INVALID_RESULT");
  const storage = await createAttendanceArchiveStorage(admin,{organizationId,jobId,leaseId:result.leaseId});
  const bytes = await storage.readPart("manifest.json",result.manifestBytes);
  const manifest = readAttendanceArchiveManifest(bytes,result.manifestSha256);
  if (manifest.version !== 2 || manifest.format !== result.format ||
      manifest.rowCount !== result.rowCount || manifest.parts.length !== result.partCount)
    throw Error("ATTENDANCE_ARCHIVE_INVALID_RESULT");
  if (partNumber === null)
    return {bytes,name:"manifest.json",contentType:"application/json",sha256:result.manifestSha256};
  const part = manifest.parts[partNumber-1];
  if (!part) return null;
  if (part.bytes > MAX_ATTENDANCE_DOWNLOAD_BYTES) throw Error("ATTENDANCE_ARCHIVE_DOWNLOAD_LIMIT");
  const contents = await storage.readPart(part.filename,part.bytes);
  if (attendanceExportDigest(contents) !== part.sha256) throw Error("ATTENDANCE_ARCHIVE_PART_HASH_MISMATCH");
  return {bytes:contents,name:part.filename,contentType:mime.get(manifest.format),sha256:part.sha256};
}
