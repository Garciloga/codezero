// Synthetic export throughput only. No HTTP, no DB, no production access.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { attendanceXlsx, attendanceDetailPdf, attendanceExportDigest } from '../lib/time-tracking/enterprise-export.mjs';
const args=process.argv.slice(2);
if(args.length && (args.length!==2 || args[0]!=='--output' || !args[1])) {
  throw Error('Usage: node scripts/attendance-enterprise-export-benchmark.mjs [--output NEW_DIRECTORY]');
}
const output=args[1];
if(output)mkdirSync(output);
const columns=['Empleado','Sucursal','Fecha','Tipo','Minutos','Estado'];
for(const count of [800,1000,2000,5000,10000]){
  const begin=performance.now(), cpuStart=process.cpuUsage();
  const batchTimes=[];
  const manifestParts=[];
  const scenarioDirectory=output ? join(output,String(count)) : null;
  if(scenarioDirectory)mkdirSync(scenarioDirectory);let rows=0, files=0, bytes=0, batch=[columns];
  function flush(){
    if(batch.length===1)return;
    const start=performance.now();
    const data=attendanceXlsx(batch);
    const sha256=attendanceExportDigest(data);
    batchTimes.push(performance.now()-start);
    const part=files+1;
    const filename='asistencia-'+String(part).padStart(3,'0')+'.xlsx';
    if(scenarioDirectory)writeFileSync(join(scenarioDirectory,filename),data,{flag:'wx'});
    manifestParts.push({part,filename,firstRow:rows+1,rowCount:batch.length-1,bytes:data.length,sha256});
    rows+=batch.length-1;files++;bytes+=data.length;batch=[columns];
  }
  for(let day=1;day<=30;day++)for(let emp=1;emp<=count;emp++)for(const type of ['ENTRADA','PAUSA','REANUDAR','SALIDA']){
    batch.push(['QA-'+emp,'QA-'+(emp%20+1),'2026-11-'+String(day).padStart(2,'0'),type,0,'SINTETICO']);
    if(batch.length===10001)flush();
  }
  flush();
  if(rows!==count*30*4)throw Error('ROW_LOSS');
  const manifest=JSON.stringify({
    version:1,scope:'synthetic benchmark',employees:count,period:{from:'2026-11-01',to:'2026-11-30'},
    rowCount:rows,totalBytes:bytes,parts:manifestParts,
  },null,2)+'\n';
  if(scenarioDirectory)writeFileSync(join(scenarioDirectory,'manifest.json'),manifest,{flag:'wx'});
  const pdf=attendanceDetailPdf([columns,...Array.from({length:30},(_,i)=>['QA-1','QA-1','2026-11-'+String(i+1).padStart(2,'0'),'JORNADA',480,'SINTETICO'])]);
  batchTimes.sort((a,b)=>a-b);
  const percentile=p=>Math.round(batchTimes[Math.ceil(p*batchTimes.length)-1]);
  const cpu=process.cpuUsage(cpuStart);
  console.log(JSON.stringify({batchP50Ms:percentile(0.50),batchP95Ms:percentile(0.95),batchP99Ms:percentile(0.99),
    manifestSha256:attendanceExportDigest(Buffer.from(manifest)),processPeakRssKiB:process.resourceUsage().maxRSS,cpuMs:Math.round((cpu.user+cpu.system)/1000),employees:count,rows,files,bytes,pdfBytes:pdf.length,elapsedMs:Math.round(performance.now()-begin),scope:'synthetic export rendering only; not concurrent attendance or production certification'}));
}
