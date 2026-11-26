// Synthetic export throughput only. No HTTP, no DB, no production access.
import { performance } from 'node:perf_hooks';
import { attendanceXlsx, attendanceDetailPdf, attendanceExportDigest } from '../lib/time-tracking/enterprise-export.mjs';
const columns=['Empleado','Sucursal','Fecha','Tipo','Minutos','Estado'];
for(const count of [800,1000,2000]){
  const begin=performance.now();let rows=0, files=0, bytes=0, batch=[columns];
  function flush(){
    if(batch.length===1)return;
    const data=attendanceXlsx(batch);attendanceExportDigest(data);
    rows+=batch.length-1;files++;bytes+=data.length;batch=[columns];
  }
  for(let day=1;day<=30;day++)for(let emp=1;emp<=count;emp++)for(const type of ['ENTRADA','PAUSA','REANUDAR','SALIDA']){
    batch.push(['QA-'+emp,'QA-'+(emp%20+1),'2026-11-'+String(day).padStart(2,'0'),type,0,'SINTETICO']);
    if(batch.length===10001)flush();
  }
  flush();
  if(rows!==count*30*4)throw Error('ROW_LOSS');
  const pdf=attendanceDetailPdf([columns,...Array.from({length:30},(_,i)=>['QA-1','QA-1','2026-11-'+String(i+1).padStart(2,'0'),'JORNADA',480,'SINTETICO'])]);
  console.log(JSON.stringify({employees:count,rows,files,bytes,pdfBytes:pdf.length,elapsedMs:Math.round(performance.now()-begin),scope:'synthetic export rendering only; not concurrent attendance or production certification'}));
}
