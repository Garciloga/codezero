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

test("exports snapshot parts in every format and withholds the manifest on ordinal gaps", async () => {
  const {exportAttendanceSnapshot}=await import("../lib/time-tracking/attendance-snapshot-export.mjs");
  const record={
    employeeName:"=Ana",employeeNumber:"00042",workDate:"2026-11-01",
    effectiveStart:"2026-11-01T10:00:00-06:00",effectiveEnd:null,workedMinutes:480,
    regularMinutes:480,overtimeMinutes:0,cardStatus:"APPROVED",scheduledBranch:"台北",department:null,
    entryPresence:"PROVISIONAL",presenceReview:"CONFIRMED",verifiedBranch:null,entryCapturedAt:null,
    entryReceivedAt:null,entryTimezone:null,exitCapturedAt:null,exitReceivedAt:null,exitTimezone:null,
  };
  const rows=Array.from({length:201},(_,i)=>({ordinal:i+1,row_data:record}));
  const stored=new Map();
  const store={putVerified:async(name,bytes)=>stored.set(name,bytes)};
  const options={expectedRows:rows.length,readPage:async(after,limit)=>rows.slice(after,after+limit),store};
  for (const [format,partCount] of [["csv",1],["xlsx",1],["pdf",2]]) {
    stored.clear();
    const result=await exportAttendanceSnapshot({...options,format});
    const manifest=await verifyAttendanceArchive(stored.get("manifest.json"),result.manifestSha256,async(name)=>stored.get(name));
    assert.equal(manifest.parts.length,partCount);
    assert.equal(manifest.rowCount,201);
    const firstPart=stored.get(manifest.parts[0].filename);
    if (format==="csv") assert.match(firstPart.toString(),/"'=Ana","00042","2026-11-01","2026-11-01T16:00:00.000Z"/);
    if (format==="xlsx") assert.equal(firstPart.subarray(0,2).toString(),"PK");
    if (format==="pdf") assert.equal(firstPart.subarray(0,4).toString(),"%PDF");
  }
  for (const [readPage,error] of [
    [async(after,limit)=>after===200 ? [] : rows.slice(after,after+limit),/SNAPSHOT_INCOMPLETE/],
    [async(after,limit)=>after===200 ? [{...rows[200],ordinal:200}] : rows.slice(after,after+limit),/SNAPSHOT_ORDINAL_MISMATCH/],
    [async(after,limit)=>after===201 ? [{ordinal:202}] : rows.slice(after,after+limit),/SNAPSHOT_TOTAL_MISMATCH/],
  ]) {
    stored.clear();
    await assert.rejects(exportAttendanceSnapshot({...options,format:"pdf",readPage}),error);
    assert.equal(stored.has("manifest.json"),false);
    assert.equal(stored.has("asistencia-001.pdf"),true);
  }
});

test("attendance worker publishes a verified manifest and respects the job budget", async () => {
  const {runAttendanceReportJob}=await import("../lib/time-tracking/attendance-report-job.mjs");
  const organizationId="00000000-0000-0000-0000-000000000001";
  const id="00000000-0000-0000-0000-000000000002";
  const lease="00000000-0000-0000-0000-000000000003";
  const objectPath=organizationId+"/"+id+"/"+lease+"/manifest.json";
  const job={id,lease,payload:{organizationId,format:"csv",from:"2026-11-01",to:"2026-11-30"}};
  let object;
  let now=0;
  const admin={
    rpc:async(name,args)=>{
      assert.equal(name,"tt_capture_report_snapshot");
      assert.deepEqual(args,{p_job:id,p_lease:lease});
      return {data:0,error:null};
    },
    from(name){
      assert.equal(name,"tt_report_snapshot_rows");
      return {
        select(){return this;},
        eq(field,value){assert.deepEqual([field,value],["job_id",id]);return this;},
        gt(field,value){assert.deepEqual([field,value],["ordinal",0]);return this;},
        order(){return this;},
        async limit(){return {data:[],error:null};},
      };
    },
    storage:{
      async getBucket(){return {data:{public:false,file_size_limit:8388608},error:null};},
      from(){
        return {
          async upload(path,bytes){assert.equal(path,objectPath);object=bytes;},
          async download(path){assert.equal(path,objectPath);return {data:new Blob([object]),error:null};},
        };
      },
    },
  };
  const ok=await runAttendanceReportJob(admin,job,100,()=>now);
  assert.equal(ok.ok,true);
  assert.equal(ok.result.manifestSha256,attendanceExportDigest(object));
  assert.equal(ok.result.rowCount,0);
  assert.equal(ok.result.leaseId,lease);
  now=100;
  object=undefined;
  const expired=await runAttendanceReportJob(admin,job,100,()=>now);
  assert.deepEqual(expired,{ok:false,error:"ATTENDANCE_REPORT_BUDGET_EXHAUSTED",retryable:true});
  assert.equal(object,undefined);
});

test("archive recovery verifies the manifest and the requested part before returning bytes", async () => {
  const {readAttendanceReportFile}=await import("../lib/time-tracking/attendance-archive-download.mjs");
  const org="00000000-0000-0000-0000-000000000001";
  const job="00000000-0000-0000-0000-000000000002";
  const leaseId="00000000-0000-0000-0000-000000000003";
  const path=org+"/"+job+"/"+leaseId+"/";
  const bytes=Buffer.from(JSON.stringify(manifest));
  const objects=new Map([["manifest.json",bytes],...files]);
  const reads=[];
  const admin={storage:{
    async getBucket(){return {data:{public:false,file_size_limit:8388608},error:null};},
    from(){return {async download(key){
      assert.ok(key.startsWith(path));
      const name=key.slice(path.length);
      reads.push(name);
      return {data:new Blob([objects.get(name)]),error:null};
    }};},
  }};
  const result={leaseId,manifestSha256:attendanceExportDigest(bytes),manifestBytes:bytes.length,format:"csv",rowCount:3,partCount:2};
  assert.equal((await readAttendanceReportFile(admin,org,job,result,null)).name,"manifest.json");
  assert.deepEqual(reads.splice(0),["manifest.json"]);
  const file=await readAttendanceReportFile(admin,org,job,result,2);
  assert.deepEqual(Buffer.from(file.bytes),second);
  assert.deepEqual(reads.splice(0),["manifest.json",parts[1].filename]);
  assert.equal(await readAttendanceReportFile(admin,org,job,result,3),null);
  objects.set(parts[1].filename,Buffer.alloc(second.length));
  await assert.rejects(readAttendanceReportFile(admin,org,job,result,2),/PART_HASH_MISMATCH/);
  await assert.rejects(readAttendanceReportFile(admin,org,job,{...result,manifestSha256:"invalid"},1),/MANIFEST_HASH_MISMATCH/);
});
