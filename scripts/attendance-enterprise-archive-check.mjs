import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { join } from "node:path";
import { verifyAttendanceArchive } from "../lib/time-tracking/attendance-archive.mjs";

const [directory, digest, ...extra] = process.argv.slice(2);
if (!directory || !/^[0-9a-f]{64}$/.test(digest ?? "") || extra.length) {
  throw Error("Usage: node scripts/attendance-enterprise-archive-check.mjs DIRECTORY EXPECTED_MANIFEST_SHA256");
}

async function readFileBounded(name, limit) {
  const file = await open(join(directory, name), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > limit) throw Error("ATTENDANCE_ARCHIVE_INVALID_FILE");
    const buffer = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const {bytesRead} = await file.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== stat.size) throw Error("ATTENDANCE_ARCHIVE_INVALID_FILE");
    return buffer.subarray(0, offset);
  } finally {
    await file.close();
  }
}

const manifestBytes = await readFileBounded("manifest.json", 2 * 1024 * 1024);
const manifest = await verifyAttendanceArchive(manifestBytes, digest, readFileBounded);
console.log(JSON.stringify({format:manifest.format, parts:manifest.parts.length, rows:manifest.rowCount, bytes:manifest.totalBytes}));
