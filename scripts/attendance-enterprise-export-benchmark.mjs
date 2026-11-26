// Synthetic export throughput only. No HTTP, no DB, no production access.
import { mkdirSync, readFileSync, writeFileSync, linkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { attendanceXlsx, attendanceDetailPdf, attendanceExportDigest } from '../lib/time-tracking/enterprise-export.mjs';
import { persistAttendanceArchive } from '../lib/time-tracking/attendance-archive-publication.mjs';

const args=process.argv.slice(2);
if(args.length && (args.length!==2 || args[0]!=='--output' || !args[1])) {
  throw Error('Usage: node scripts/attendance-enterprise-export-benchmark.mjs [--output NEW_DIRECTORY]');
}
const output=args[1];
if(output)mkdirSync(output);
const columns=['Empleado','Sucursal','Fecha','Tipo','Minutos','Estado'];

function* xlsxChunks(count, batchTimes) {
  let batch=[columns];
  for(let day=1;day<=30;day++)for(let emp=1;emp<=count;emp++)for(const type of ['ENTRADA','PAUSA','REANUDAR','SALIDA']){
    batch.push(['QA-'+emp,'QA-'+(emp%20+1),'2026-11-'+String(day).padStart(2,'0'),type,0,'SINTETICO']);
    if(batch.length!==10001)continue;
    const start=performance.now();
    const bytes=attendanceXlsx(batch);
    batchTimes.push(performance.now()-start);
    yield {rowCount:batch.length-1,bytes};
    batch=[columns];
  }
  if(batch.length>1){
    const start=performance.now();
    const bytes=attendanceXlsx(batch);
    batchTimes.push(performance.now()-start);
    yield {rowCount:batch.length-1,bytes};
  }
}

for(const count of [800,1000,2000,5000,10000]){
  const begin=performance.now(), cpuStart=process.cpuUsage();
  const batchTimes=[];
  const scenarioDirectory=output ? join(output,String(count)) : null;
  if(scenarioDirectory)mkdirSync(scenarioDirectory);
  const {manifest,manifestSha256}=await persistAttendanceArchive({
    format:"xlsx",expectedRows:count*30*4,chunks:xlsxChunks(count,batchTimes),
    metadata:{scope:"synthetic benchmark",employees:count,period:{from:"2026-11-01",to:"2026-11-30"}},
    store:{async putVerified(name,bytes,_contentType,digest){
      // Without --output the benchmark measures synthetic rendering and hashing only.
      if(!scenarioDirectory)return;
      const path=join(scenarioDirectory,name);
      const staged=name==="manifest.json"?path+".pending":path;
      writeFileSync(staged,bytes,{flag:"wx"});
      if(attendanceExportDigest(readFileSync(staged))!==digest)throw Error("ATTENDANCE_ARCHIVE_PART_HASH_MISMATCH");
      if(staged!==path){
        linkSync(staged,path);
        unlinkSync(staged);
      }
    }},
  });
  const pdf=await attendanceDetailPdf([columns,...Array.from({length:30},(_,i)=>['QA-1','QA-1','2026-11-'+String(i+1).padStart(2,'0'),'JORNADA',480,'SINTETICO'])]);
  batchTimes.sort((a,b)=>a-b);
  const percentile=p=>Math.round(batchTimes[Math.ceil(p*batchTimes.length)-1]);
  const cpu=process.cpuUsage(cpuStart);
  console.log(JSON.stringify({batchP50Ms:percentile(0.50),batchP95Ms:percentile(0.95),batchP99Ms:percentile(0.99),
    manifestSha256,processPeakRssKiB:process.resourceUsage().maxRSS,cpuMs:Math.round((cpu.user+cpu.system)/1000),
    employees:count,rows:manifest.rowCount,files:manifest.parts.length,bytes:manifest.totalBytes,pdfBytes:pdf.length,
    elapsedMs:Math.round(performance.now()-begin),scope:'synthetic export rendering only; not concurrent attendance or production certification'}));
}
