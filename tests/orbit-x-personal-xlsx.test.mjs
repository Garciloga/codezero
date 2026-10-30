import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateRawSync} from 'node:zlib';
import {personalReportResponse} from '../lib/orbit-report.ts';
import {personalAnalyticsRows,personalAnalyticsCsv} from '../lib/orbit-analytics-view.ts';
import {xlsxTable,xlsxReport} from '../lib/business-intelligence/export.mjs';
import {generateReport} from '../lib/business-intelligence/engine.mjs';

function entries(zip){
 const data=Buffer.from(zip),found=new Map();let off=0;
 while(off+30<=data.length&&data.readUInt32LE(off)===0x04034b50){
  const size=data.readUInt32LE(off+18),nameBytes=data.readUInt16LE(off+26),extra=data.readUInt16LE(off+28);
  const name=data.subarray(off+30,off+30+nameBytes).toString('utf8');
  const start=off+30+nameBytes+extra;
  found.set(name,inflateRawSync(data.subarray(start,start+size)).toString('utf8'));
  off=start+size;
 }
 assert.equal(data.readUInt32LE(data.length-22),0x06054b50,'valid ZIP central directory');
 return found;
}
const own=()=>({readAt:'2026-10-28',progressAvailable:true,evidenceAvailable:true,row:{
 total:2,completed:1,percent:50,competencies:[
  {name:'=HYPERLINK("https://evil.example","click")',level:3,count:4,expected:4},
  {name:'Comunicación & análisis',level:0,count:1,expected:2},
 ],privateNote:'DO_NOT_EXPORT',user_id:'FORBIDDEN_USER_ID'
}});
const url=suffix=>new URL('https://example.test/analytics/export'+suffix);

test('a real XLSX downloads once from the same private personal reader and permits no formula cells',async()=>{
 let reads=0;
 const response=await personalReportResponse(url('?periodo=30&format=xlsx'),async filters=>{
  reads++;assert.equal(filters.period,'30');assert.ok(!Object.hasOwn(filters,'user_id'));return own();
 });
 assert.equal(reads,1);
 assert.equal(response.status,200);
 assert.match(response.headers.get('content-type'),/spreadsheetml\.sheet/);
 assert.match(response.headers.get('content-disposition'),/garciloga-informe-personal\.xlsx/);
 assert.equal(response.headers.get('cache-control'),'private, no-store, max-age=0');
 assert.equal(response.headers.get('vary'),'Cookie');
 const zip=entries(await response.arrayBuffer());
 assert.equal(zip.size,5);
 const sheet=zip.get('xl/worksheets/sheet1.xml');
 assert.match(zip.get('xl/workbook.xml'),/Informe personal/);
 assert.match(sheet,/Comunicación &amp; análisis/);
 assert.match(sheet,/HYPERLINK/);
 assert.match(sheet,/t="inlineStr"/);
 assert.doesNotMatch(sheet,/<f(?: |>)|DO_NOT_EXPORT|FORBIDDEN_USER_ID/,'no formulas or private columns');
 assert.match(sheet,/<v>50<\/v>/,'numeric completion rate retained');
 assert.match(sheet,/r="D11"/,'all four competency columns must be preserved');
 assert.match(sheet,/Nivel con evidencia suficiente/);
 // A count of 1 cannot certify a competency level of zero.
 assert.match(sheet,/Comunicación &amp; análisis/);
 assert.match(sheet,/r="B11" t="inlineStr"/,'insufficient evidence stays blank, never a numeric zero');
});
test('CSV remains the default and uses the exact same authorized row projection',async()=>{
 const report=own();
 const response=await personalReportResponse(url('?periodo=30'),async()=>report);
 assert.equal(response.status,200);
 assert.match(response.headers.get('content-type'),/text\/csv/);
 // Compare bytes: Response.text() drops the UTF-8 BOM that Excel needs.
 const text=new TextDecoder('utf-8',{ignoreBOM:true}).decode(await response.arrayBuffer());
 assert.equal(text,personalAnalyticsCsv(report));
 assert.ok(text.startsWith('\uFEFF'));
 assert.ok(!text.includes('DO_NOT_EXPORT')&&!text.includes('FORBIDDEN_USER_ID'));
 assert.deepEqual(personalAnalyticsRows(report)[0],['Garciloga · informe personal autorizado']);
});
test('invalid or duplicated XLSX formats, identities and corporate scopes never call the reader',async()=>{
 let reads=0;const reader=async()=>{reads++;return own();};
 for(const suffix of ['?format=pdf','?format=xlsx&format=csv','?format=xlsx&user_id=other','?format=xlsx&empresa=00000000-0000-4000-8000-000000000001','?format=xlsx&periodo=30&periodo=90']){
  const response=await personalReportResponse(url(suffix),reader);
  assert.equal(response.status,400,suffix);
  assert.equal(response.headers.get('cache-control'),'private, no-store, max-age=0');
 }
 assert.equal(reads,0);
});
test('existing business XLSX paths still encode summary and trend sheets',()=>{
 const organizationId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const report=generateReport([],{organizationId,from:'2026-10-01',to:'2026-10-01'});
 assert.match(entries(xlsxReport(report,'summary')).get('xl/workbook.xml'),/Resumen/);
 assert.match(entries(xlsxReport(report,'trend')).get('xl/workbook.xml'),/Tendencia/);
 assert.match(entries(xlsxReport(report)).get('xl/workbook.xml'),/Indicadores/);
 const sheet=entries(xlsxTable([['A','B'],['x',1]],{sheetName:'Prueba',widths:[20,20]})).get('xl/worksheets/sheet1.xml');
 assert.match(sheet,/r="B2"/);
 assert.throws(()=>xlsxTable([['A','B']],{sheetName:'Bad',widths:[20]}),/INVALID_EXPORT_WIDTHS/);
});

test('incomplete or filtered-out personal data cannot produce successful CSV or Excel files',async()=>{
 for(const suffix of ['?format=csv','?format=xlsx']){
  for(const broken of [
   {...own(),row:undefined},
   {...own(),progressAvailable:false},
   {...own(),evidenceAvailable:false},
   {...own(),row:null},
  ]){
   let reads=0;
   const response=await personalReportResponse(url(suffix),async()=>{reads++;return broken;});
   assert.equal(reads,1);
   assert.equal(response.status,503,suffix);
   assert.match(response.headers.get('content-type'),/application\/json/);
   assert.equal(response.headers.get('cache-control'),'private, no-store, max-age=0');
   assert.equal(response.headers.get('content-disposition'),null);
   assert.ok(!(await response.text()).includes('DO_NOT_EXPORT'));
  }
 }
});
