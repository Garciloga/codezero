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

test("publishes the manifest only after complete, ordered verified writes", async()=>{
  const {persistAttendanceArchive}=await import("../lib/time-tracking/attendance-archive-publication.mjs");
  const writes=[];
  const source={format:"csv",expectedRows:3,chunks:[{rowCount:2,bytes:first},{rowCount:1,bytes:second}]};
  const store={async putVerified(name,data,_mime,digest){
    assert.equal(attendanceExportDigest(data),digest);
    writes.push(name);
  }};
  const result=await persistAttendanceArchive({...source,store});
  assert.deepEqual(writes,["asistencia-001.csv","asistencia-002.csv","manifest.json"]);
  assert.equal(result.manifest.rowCount,3);
  writes.length=0;
  await assert.rejects(persistAttendanceArchive({...source,expectedRows:4,store}),/TOTAL_MISMATCH/);
  assert.deepEqual(writes,["asistencia-001.csv","asistencia-002.csv"]);
  const failed=[];
  await assert.rejects(persistAttendanceArchive({...source,store:{async putVerified(name){
    failed.push(name);
    throw Error("failed upload");
  }}}),/failed upload/);
  assert.deepEqual(failed,["asistencia-001.csv"]);
});

function fakeStorage({ isPublic = false } = {}) {
  const objects = new Map();
  const api = {
    async upload(path,data,{upsert}) {
      assert.equal(upsert,false);
      if (objects.has(path)) return {error:{code:"Duplicate"}};
      objects.set(path,Buffer.from(data));
      return {error:null};
    },
    async download(path) {
      const bytes = objects.get(path);
      return bytes ? {data:new Blob([bytes])} : {error:{code:"NotFound"}};
    },
  };
  return {objects,admin:{storage:{
    async getBucket(name) {
      assert.equal(name,"attendance-report-archives");
      return {data:{public:isPublic,file_size_limit:8388608}};
    },
    from:name=>{assert.equal(name,"attendance-report-archives");return api;},
  }}};
}

test("private storage isolates lease attempts, reuses identical bytes and refuses conflicts",async()=>{
  const {createAttendanceArchiveStorage,persistAttendanceArchive}=await import("../lib/time-tracking/attendance-archive-publication.mjs");
  const {admin,objects}=fakeStorage();
  const scope={
    organizationId:"10000000-0000-0000-0000-000000000001",jobId:"20000000-0000-0000-0000-000000000001",
    leaseId:"30000000-0000-0000-0000-000000000001",
  };
  const store=await createAttendanceArchiveStorage(admin,scope);
  const source={format:"csv",expectedRows:2,chunks:[{rowCount:2,bytes:first}],store};
  const original=await persistAttendanceArchive(source);
  assert.deepEqual(await persistAttendanceArchive(source),original);
  const bytes=await store.readPart("manifest.json",original.manifestBytes);
  await verifyAttendanceArchive(bytes,original.manifestSha256,store.readPart);
  const other=await createAttendanceArchiveStorage(admin,{...scope,leaseId:"30000000-0000-0000-0000-000000000002"});
  await assert.rejects(other.readPart("manifest.json",original.manifestBytes),/READ_FAILED/);
  const interrupted={...source,store:{async putVerified(name,bytes,mime,digest){
    if(name==="manifest.json")throw Error("worker interrupted");
    await other.putVerified(name,bytes,mime,digest);
  }}};
  await assert.rejects(persistAttendanceArchive(interrupted),/worker interrupted/);
  await assert.rejects(other.readPart("manifest.json",original.manifestBytes),/READ_FAILED/);
  assert.deepEqual(await persistAttendanceArchive({...source,store:other}),original);

  await assert.rejects(store.readPart("../manifest.json",original.manifestBytes),/INVALID_FILE/);
  await assert.rejects(persistAttendanceArchive({...source,chunks:[{rowCount:2,bytes:Buffer.alloc(first.length)}]}),/PART_HASH_MISMATCH/);
  assert.deepEqual(objects.get(Object.values(scope).join("/")+"/asistencia-001.csv"),first);
  await assert.rejects(createAttendanceArchiveStorage(fakeStorage({isPublic:true}).admin,scope),/PRIVATE_STORAGE_UNAVAILABLE/);
});
