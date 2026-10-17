import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateRawSync} from 'node:zlib';
import {generateReport} from '../lib/business-intelligence/engine.mjs';
import {csvValue,detailTable,csvReport,csvExecutiveSummary,xlsxReport,summaryTable,trendTable,csvTrendReport,xlsxCell} from '../lib/business-intelligence/export.mjs';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const report=generateReport([{organization_id:id,day:'2026-10-01',segment:'north',metric:'revenue_cents',value:777}],{
 organizationId:id,from:'2026-10-01',to:'2026-10-01',source:'simulated'
});
test('CSV is UTF-8 BOM, escaped, with deterministic business columns',()=>{
 const csv=csvReport(report);
 assert.ok(csv.startsWith('\uFEFF'));
 assert.match(csv,/Dia UTC,?"/);
 assert.match(csv,/"2026-10-01","revenue_cents","north","777","MXN_cents","simulated"/);
 assert.equal(csvValue('=SUM(A1:A2)'),"\"'=SUM(A1:A2)\"");
 assert.equal(csvValue('\t+1'),"\"'\t+1\"");
 assert.equal(csvValue('a"b'),'"a""b"');
});
test('XLSX has readable ZIP members, worksheet and numeric cells',()=>{
 const zip=xlsxReport(report);
 assert.equal(zip.readUInt32LE(0),0x04034b50);
 const result={};let off=0;
 while(off<zip.length&&zip.readUInt32LE(off)===0x04034b50){
   const compressed=zip.readUInt32LE(off+18),nameSize=zip.readUInt16LE(off+26),extra=zip.readUInt16LE(off+28);
   const name=zip.subarray(off+30,off+30+nameSize).toString('utf8');
   const start=off+30+nameSize+extra;
   result[name]=inflateRawSync(zip.subarray(start,start+compressed)).toString('utf8');
   off=start+compressed;
 }
 assert.equal(Object.keys(result).length,5);
 assert.match(result['xl/worksheets/sheet1.xml'],/<v>777<\/v>/);
 assert.match(result['xl/worksheets/sheet1.xml'],/simulated/);
 assert.match(result['xl/workbook.xml'],/Indicadores/);
 assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);
});
test('empty data produces header-only spreadsheet without leaking organization ids',()=>{
 const empty=generateReport([],{organizationId:id,from:'2026-10-01',to:'2026-10-01'});
 assert.equal(empty.measures.find(x=>x.key==='revenue_cents').value,null);
 assert.ok(!csvReport(empty).includes(id));
 assert.ok(xlsxReport(empty).length>400);
});

test('executive export includes previous period and comparison, marked simulated',()=>{
 const summary=csvExecutiveSummary(report);
 assert.match(summary,/Periodo actual/);
 assert.match(summary,/Periodo anterior/);
 assert.match(summary,/Ingresos confirmados/);
 assert.match(summary,/simulated/);
 assert.ok(!summary.includes(id));
 const table=summaryTable(report);
 assert.equal(table.headers.length,17);
 assert.equal(table.rows.length,report.measures.length+1);
 assert.ok(table.rows[0].length===17);
 const revenueIndex=report.measures.findIndex(m=>m.key==='revenue_cents');
 assert.ok(revenueIndex>=0);
 assert.equal(table.rows[revenueIndex][10],1);
 assert.equal(table.rows[revenueIndex][11],1);
 const workbook=xlsxReport(report,'summary');
 let off=0,xml='';
 while(off<workbook.length&&workbook.readUInt32LE(off)===0x04034b50){
  const size=workbook.readUInt32LE(off+18);
  const namelen=workbook.readUInt16LE(off+26),extra=workbook.readUInt16LE(off+28);
  const name=workbook.subarray(off+30,off+30+namelen).toString('utf8');
  const start=off+30+namelen+extra;
  if(name==='xl/workbook.xml')xml=inflateRawSync(workbook.subarray(start,start+size)).toString('utf8');
  off=start+size;
 }
 assert.match(xml,/Resumen/);
 assert.throws(()=>xlsxReport(report,'unsafe'),/INVALID_EXPORT_SCOPE/);
});

test('unknown summary values are exported explicitly rather than fabricated zeros',()=>{
 const empty=generateReport([],{organizationId:id,from:'2026-10-01',to:'2026-10-01'});
 const {rows}=summaryTable(empty);
 assert.equal(rows[0][5],'Sin datos');
 assert.equal(rows[0][6],'Sin datos');
 assert.equal(rows.at(-1)[12],null);
 const text=csvExecutiveSummary(empty);
 assert.match(text,/Sin datos/);
 // Zero in the coverage column is correct: no observation was provided.
 assert.ok(rows.slice(0,empty.measures.length).every(r=>r[5]==='Sin datos'&&r[10]===0&&r[11]===1));
 const workbook=xlsxReport(empty,'summary');
 assert.ok(workbook.length>400);
});

test('large integers retain exact spreadsheet precision without numeric rounding',()=>{
 const value=1000000000000001;
 const largeReport=generateReport([{organization_id:id,day:'2026-10-01',segment:'north',metric:'revenue_cents',value}],{
   organizationId:id,from:'2026-10-01',to:'2026-10-01'
 });
 assert.match(csvReport(largeReport),/1000000000000001/);
 assert.ok(csvValue(value).includes("'1000000000000001"));
 const buf=xlsxReport(largeReport,'detail');
 let xml='',off=0;
 while(off<buf.length&&buf.readUInt32LE(off)===0x04034b50){
  const len=buf.readUInt32LE(off+18),nl=buf.readUInt16LE(off+26),ex=buf.readUInt16LE(off+28);
  const name=buf.subarray(off+30,off+30+nl).toString('utf8');
  const next=off+30+nl+ex;
  if(name==='xl/worksheets/sheet1.xml')xml=inflateRawSync(buf.subarray(next,next+len)).toString('utf8');
  off=next+len;
 }
 assert.match(xml,/t="inlineStr"><is><t>1000000000000001<\/t>/);
 assert.doesNotMatch(xml,/<v>1000000000000001<\/v>/);
});

test('BI-generated negative percentages remain numeric in CSV; untrusted strings remain escaped',()=>{
 assert.equal(csvValue(-12.5),'"-12.5"');
 assert.equal(csvValue('-12.5'),'"\'-12.5"');
 assert.equal(csvValue(1000000000000001),'"\'1000000000000001"');
 assert.equal(csvValue('=SUM(2,2)'),'"\'=SUM(2,2)"');
});

test('XLSX cell representation has an explicit high-precision boundary',()=>{
 assert.equal(xlsxCell(777,'D2'),'<c r="D2"><v>777</v></c>');
 assert.equal(xlsxCell(1000000000000001,'D2'),'<c r="D2" t="inlineStr"><is><t>1000000000000001</t></is></c>');
 assert.equal(xlsxCell(null,'D2'),'<c r="D2" t="inlineStr"><is><t></t></is></c>');
 assert.match(xlsxCell('<unsafe>','D2'),/&lt;unsafe&gt;/);
});

test('XLSX worksheets freeze header row and enable filters for both scopes',()=>{
 for(const scope of ['detail','summary']){
  const zip=xlsxReport(report,scope);
  let xml='',pos=0;
  while(pos<zip.length&&zip.readUInt32LE(pos)===0x04034b50){
   const size=zip.readUInt32LE(pos+18),nl=zip.readUInt16LE(pos+26),extra=zip.readUInt16LE(pos+28);
   const name=zip.subarray(pos+30,pos+30+nl).toString('utf8');
   const begin=pos+30+nl+extra;
   if(name==='xl/worksheets/sheet1.xml')xml=inflateRawSync(zip.subarray(begin,begin+size)).toString('utf8');
   pos=begin+size;
  }
  assert.match(xml,/<pane ySplit="1" topLeftCell="A2"/);
  assert.match(xml,/<cols><col min="1"/);
  assert.match(xml,scope==='summary'?/<autoFilter ref="A1:Q11"\/>/:/<autoFilter ref="A1:F2"\/>/);
 }
});

test('executive rows expose previous coverage and comparability status',()=>{
 const r=generateReport([
  {organization_id:id,day:'2026-09-30',segment:'overall',metric:'active_employees',value:2},
  {organization_id:id,day:'2026-10-01',segment:'overall',metric:'active_employees',value:3}
 ],{organizationId:id,from:'2026-10-01',to:'2026-10-02'});
 const row=summaryTable(r).rows.find(x=>x[3]==='Empleados activos');
 assert.equal(row.length,17);
 assert.equal(row[13],1);
 assert.equal(row[14],2);
 assert.equal(row[15],'2026-09-30');
 assert.equal(row[16],'stale_current');
 assert.equal(row[7],'Sin datos');
 assert.match(csvExecutiveSummary(r),/stale_current/);
});

test('unrepresentable percentage is not exported as a fabricated numeric value',()=>{
 const data=[
  {organization_id:id,day:'2026-10-01',segment:'overall',metric:'revenue_cents',value:1},
  {organization_id:id,day:'2026-10-02',segment:'overall',metric:'revenue_cents',value:Number.MAX_SAFE_INTEGER}
 ];
 const r=generateReport(data,{organizationId:id,from:'2026-10-02',to:'2026-10-02'});
 const row=summaryTable(r).rows.find(x=>x[3]==='Ingresos confirmados (centavos MXN)');
 assert.equal(row[5],Number.MAX_SAFE_INTEGER);
 assert.equal(row[6],1);
 assert.equal(row[7],'Sin datos');
 assert.equal(row[16],'unsafe_ratio');
 const csv=csvExecutiveSummary(r);
 assert.match(csv,/unsafe_ratio/);
 assert.ok(!csv.includes('Infinity'));
 assert.ok(!csv.includes('NaN'));
});

test('CSV and XLSX cells fail closed for nonfinite and unsafe numeric values',()=>{
 for(const invalid of [Number.NaN,Infinity,-Infinity,Number.MAX_SAFE_INTEGER+1,-(Number.MAX_SAFE_INTEGER+1)]){
  assert.throws(()=>csvValue(invalid),/INVALID_EXPORT_VALUE/);
  assert.throws(()=>xlsxCell(invalid,'C2'),/INVALID_EXPORT_VALUE/);
 }
 assert.equal(xlsxCell(-12.5,'D2'),'<c r="D2"><v>-12.5</v></c>');
 assert.equal(csvValue(-12.5),'"-12.5"');
 assert.equal(xlsxCell(Number.MAX_SAFE_INTEGER,'D2'),'<c r="D2" t="inlineStr"><is><t>9007199254740991</t></is></c>');
});

test('XLSX output sanitizes XML 1.0 control codes and unpaired surrogates, preserving emoji',()=>{
 const cell=xlsxCell('A\u0001B\uD800\u{1F680}<b>&','A2');
 assert.ok(cell.includes('A\uFFFDB\uFFFD\u{1F680}&lt;b&gt;&amp;'));
 assert.ok(!cell.includes('\u0001'));
 assert.ok(!cell.includes('\uD800'));
});

test('trend CSV uses authorized daily aggregates and keeps unknowns distinct from zero',()=>{
 const r=generateReport([
  {organization_id:id,day:'2026-10-01',segment:'overall',metric:'revenue_cents',value:0},
  {organization_id:id,day:'2026-10-02',segment:'overall',metric:'revenue_cents',value:150}
 ],{organizationId:id,from:'2026-10-01',to:'2026-10-02',source:'live'});
 const {headers,rows}=trendTable(r);
 assert.equal(headers.length,12);
 assert.equal(rows.length,2);
 assert.equal(rows[0][0],'2026-10-01');
 assert.equal(rows[0][9],0);
 assert.equal(rows[1][9],150);
 assert.equal(rows[0][2],'Sin datos');
 assert.equal(rows[0][11],'Sin datos');
 const csv=csvTrendReport(r);
 assert.ok(csv.startsWith('\uFEFF'));
 assert.match(csv,/MXN_cents/);
 assert.match(csv,/"live"/);
 assert.ok(!csv.includes(id));
 assert.ok(!csv.includes('overall'));
});
test('trend XLSX retains filters, source label, headers and date count',()=>{
 const zip=xlsxReport(report,'trend');
 let xml='',workbook='',pos=0;
 while(pos<zip.length&&zip.readUInt32LE(pos)===0x04034b50){
  const len=zip.readUInt32LE(pos+18),nl=zip.readUInt16LE(pos+26),extra=zip.readUInt16LE(pos+28);
  const name=zip.subarray(pos+30,pos+30+nl).toString('utf8');
  const start=pos+30+nl+extra,content=inflateRawSync(zip.subarray(start,start+len)).toString('utf8');
  if(name==='xl/worksheets/sheet1.xml')xml=content;
  if(name==='xl/workbook.xml')workbook=content;
  pos=start+len;
 }
 assert.match(workbook,/Tendencia/);
 assert.match(xml,/<autoFilter ref="A1:L2"\/>/);
 assert.match(xml,/simulated/);
 assert.match(xml,/Adopcion diaria/);
 assert.doesNotMatch(xml,/aaaaaaaa-aaaa-4aaa/);
});

test('trend exports cannot serialize raw segment observations or tenant identifiers',()=>{
 const r=generateReport([
  {organization_id:id,day:'2026-10-01',segment:'overall',metric:'revenue_cents',value:Number.MAX_SAFE_INTEGER}
 ],{organizationId:id,from:'2026-10-01',to:'2026-10-01',source:'live'});
 const seeded={...r,observations:[{day:'2026-10-01',metric:'private_email',segment:'never_disclose',value:999,organization_id:id}]};
 const csv=csvTrendReport(seeded);
 assert.ok(!csv.includes('never_disclose'));
 assert.ok(!csv.includes('private_email'));
 assert.ok(!csv.includes(id));
 assert.ok(csv.includes("'9007199254740991"));
 let xml='',pos=0;const zip=xlsxReport(seeded,'trend');
 while(pos<zip.length&&zip.readUInt32LE(pos)===0x04034b50){
  const len=zip.readUInt32LE(pos+18),nl=zip.readUInt16LE(pos+26),extra=zip.readUInt16LE(pos+28);
  const name=zip.subarray(pos+30,pos+30+nl).toString('utf8');
  const start=pos+30+nl+extra;
  if(name==='xl/worksheets/sheet1.xml')xml=inflateRawSync(zip.subarray(start,start+len)).toString('utf8');
  pos=start+len;
 }
 assert.doesNotMatch(xml,/never_disclose|private_email|aaaaaaaa-aaaa/);
 assert.match(xml,/t="inlineStr"><is><t>9007199254740991<\/t>/);
});

test('detailed files identify the unit for every metric, including MXN cents',()=>{
 const table=detailTable(report);
 assert.deepEqual(table.headers,['Dia UTC','Indicador','Segmento','Valor','Unidad','Fuente']);
 assert.deepEqual(table.rows[0],['2026-10-01','revenue_cents','north',777,'MXN_cents','simulated']);
 assert.match(csvReport(report),/"777","MXN_cents","simulated"/);
 const invalid={...report,observations:[{...report.observations[0],metric:'unknown_metric'}]};
 assert.throws(()=>detailTable(invalid),/INVALID_EXPORT_METRIC/);
 assert.throws(()=>csvReport(invalid),/INVALID_EXPORT_METRIC/);
 assert.throws(()=>xlsxReport(invalid,'detail'),/INVALID_EXPORT_METRIC/);
 const sheets=xlsxReport(report,'detail');
 let xml='',off=0;
 while(off<sheets.length&&sheets.readUInt32LE(off)===0x04034b50){
  const size=sheets.readUInt32LE(off+18),nl=sheets.readUInt16LE(off+26),ex=sheets.readUInt16LE(off+28);
  const name=sheets.subarray(off+30,off+30+nl).toString('utf8'),next=off+30+nl+ex;
  if(name==='xl/worksheets/sheet1.xml')xml=inflateRawSync(sheets.subarray(next,next+size)).toString('utf8');
  off=next+size;
 }
 assert.match(xml,/<autoFilter ref="A1:F2"\/>/);
 assert.match(xml,/MXN_cents/);
});
