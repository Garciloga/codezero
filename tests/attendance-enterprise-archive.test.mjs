import test from "node:test";
import assert from "node:assert/strict";
import { attendanceExportDigest } from "../lib/time-tracking/enterprise-export.mjs";
import { attendanceArchivePart, attendanceArchiveManifest, verifyAttendanceArchive } from "../lib/time-tracking/attendance-archive.mjs";

const first = Buffer.from("header\nfirst\nsecond");
const second = Buffer.from("header\nthird");
const parts = [
  attendanceArchivePart("csv",1,1,2,first),
  attendanceArchivePart("csv",2,3,1,second),
];
const files = new Map([[parts[0].filename,first],[parts[1].filename,second]]);
const manifest = attendanceArchiveManifest("csv",parts,3);
const bytes = Buffer.from(JSON.stringify(manifest));

test("accepts a complete archive and reads its parts in order",async()=>{
  const order=[];
  const result=await verifyAttendanceArchive(bytes,attendanceExportDigest(bytes),async(name,size)=>{
    order.push(name);
    assert.equal(size,files.get(name).length);
    return files.get(name);
  });
  assert.deepEqual(order,parts.map(part=>part.filename));
  assert.equal(result.rowCount,3);
});

test("rejects missing rows, duplicate order, row gaps and unsafe file names",async()=>{
  assert.throws(()=>attendanceArchiveManifest("csv",parts,4),/TOTAL_MISMATCH/);
  assert.throws(()=>attendanceArchiveManifest("csv",[parts[0],parts[0]],4),/INVALID_PART/);
  assert.throws(()=>attendanceArchiveManifest("csv",[parts[0],{...parts[1],firstRow:4}],3),/INVALID_PART/);
  const unsafe=Buffer.from(JSON.stringify({...manifest,parts:[{...parts[0],filename:"../outside.csv"},parts[1]]}));
  await assert.rejects(verifyAttendanceArchive(unsafe,attendanceExportDigest(unsafe),()=>assert.fail("must not read unsafe path")),/INVALID_PART/);
});

test("rejects a modified manifest, missing parts and same-length corruption",async()=>{
  await assert.rejects(verifyAttendanceArchive(bytes,"0".repeat(64),()=>assert.fail("must not read before digest check")),/MANIFEST_HASH_MISMATCH/);
  await assert.rejects(verifyAttendanceArchive(bytes,attendanceExportDigest(bytes),async name=>{
    if(name===parts[1].filename)throw Error("object missing");
    return files.get(name);
  }),/object missing/);
  await assert.rejects(verifyAttendanceArchive(bytes,attendanceExportDigest(bytes),async name=>
    name===parts[1].filename?Buffer.alloc(second.length):files.get(name)),/PART_HASH_MISMATCH/);
});


test("verifies existing XLSX benchmark manifests without changing the original digest",async()=>{
  const legacyPart=attendanceArchivePart("xlsx",1,1,2,first);
  const original=Buffer.from(JSON.stringify({
    version:1,scope:"synthetic benchmark",rowCount:2,totalBytes:first.length,parts:[legacyPart],
  }));
  const verified=await verifyAttendanceArchive(original,attendanceExportDigest(original),async()=>first);
  assert.equal(verified.version,1);
  assert.equal(verified.format,"xlsx");
});
