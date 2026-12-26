import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import {personalAnalyticsRows,personalAnalyticsCsv} from '../lib/orbit-analytics-view.ts';
import {personalReportResponse} from '../lib/orbit-report.ts';

const locales=['en','pt','fr'];
const fixed=[
 'Garciloga · informe personal autorizado','Fecha de consulta','Alcance',
 'Mi información personal; no incluye datos de compañeros ni decisiones privadas de Prisma',
 'Indicador','Valor','Actividades asignadas','Actividades completadas','Avance porcentual',
 'Competencia','Nivel con evidencia suficiente /4','Evidencias consideradas','Nivel objetivo /4',
 'Nota','Los valores vacíos no equivalen a cero. La formación y la simulación no constituyen una certificación ni una decisión laboral.',
 'Informe personal','Filtros no válidos para el informe personal.','El informe personal no está disponible.',
 'Descargar informe personal CSV →','Descargar informe personal Excel →'
];
const personal=()=>({readAt:'2026-10-28',progressAvailable:true,evidenceAvailable:true,row:{
 total:3,completed:1,percent:33,competencies:[
  {name:'=HYPERLINK("private","click")',level:2,count:3,expected:4},
  {name:'Comunicación interna',level:0,count:1,expected:3},
 ],privateDecision:'DO_NOT_EXPORT',user_id:'DO_NOT_EXPORT_ID'
}});
function unzip(zip){
 const bytes=Buffer.from(zip),members={};let i=0;
 while(i+30<=bytes.length&&bytes.readUInt32LE(i)===0x04034b50){
  const size=bytes.readUInt32LE(i+18),n=bytes.readUInt16LE(i+26),extra=bytes.readUInt16LE(i+28);
  const file=bytes.subarray(i+30,i+30+n).toString('utf8');
  const start=i+30+n+extra;
  members[file]=inflateRawSync(bytes.subarray(start,start+size)).toString('utf8');
  i=start+size;
 }
 return members;
}
test('every authored personal export label exists in all three server-accessible locale dictionaries',()=>{
 const loader=readFileSync('lib/localization/server.ts','utf8');
 for(const locale of locales){
  const dict=JSON.parse(readFileSync('lib/localization/'+locale+'-client-extension.json','utf8'));
  assert.match(loader,new RegExp(locale+'-client-extension\\.json'));
  for(const label of fixed)assert.ok(typeof dict[label]==='string'&&dict[label].trim(),locale+': '+label);
 }
 const route=readFileSync('app/analytics/export/route.ts','utf8');
 assert.match(route,/await localeContext\(\)/);
 assert.match(route,/translationForLocale\(locale\)/);
 assert.doesNotMatch(route,/searchParams\.get\(['"](?:lang|locale)/);
});
for(const locale of locales)test('personal CSV and XLSX respect session language without translating a private competency ('+locale+')',async()=>{
 const dict=JSON.parse(readFileSync('lib/localization/'+locale+'-client-extension.json','utf8'));
 const t=key=>dict[key]??key;
 const data=personal();
 const rows=personalAnalyticsRows(data,t);
 assert.equal(rows[0][0],t('Garciloga · informe personal autorizado'));
 assert.equal(rows[8][0],t('Competencia'));
 assert.equal(rows[9][0],data.row.competencies[0].name,'user evidence is not editorial copy');
 assert.equal(rows[10][0],data.row.competencies[1].name,'dynamic competency stays unchanged');
 assert.equal(rows[9][1],2);
 assert.equal(rows[10][1],null,'insufficient evidence stays missing');
 const csv=personalAnalyticsCsv(data,t);
 assert.ok(csv.startsWith('\ufeff'));
 assert.ok(csv.includes(t('Nivel objetivo /4')));
 assert.ok(!csv.includes('DO_NOT_EXPORT'));
 for(const format of ['csv','xlsx']){
  const response=await personalReportResponse(new URL('https://example.test/analytics/export?format='+format),async()=>data,t);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'private, no-store, max-age=0');
  if(format==='csv'){
   assert.equal(new TextDecoder('utf-8',{ignoreBOM:true}).decode(await response.arrayBuffer()),csv);
  }else{
   const parts=unzip(await response.arrayBuffer());
   const workbook=parts['xl/workbook.xml'],sheet=parts['xl/worksheets/sheet1.xml'];
   assert.ok(workbook.includes(t('Informe personal')));
   assert.ok(sheet.includes(t('Nivel objetivo /4')));
   assert.ok(sheet.includes('HYPERLINK'));
   assert.doesNotMatch(sheet,/<f(?: |>)|DO_NOT_EXPORT/);
   assert.match(sheet,/<v>33<\/v>/);
  }
 }
});
test('localized invalid-filter and unavailable-source errors never trigger incomplete downloads',async()=>{
 const dict=JSON.parse(readFileSync('lib/localization/en-client-extension.json','utf8'));
 const t=key=>dict[key]??key;
 let reads=0;
 const invalid=await personalReportResponse(new URL('https://example.test/analytics/export?format=pdf'),async()=>{reads++;return personal();},t);
 assert.equal(invalid.status,400);
 assert.equal((await invalid.json()).error,t('Filtros no válidos para el informe personal.'));
 assert.equal(reads,0);
 const empty=await personalReportResponse(new URL('https://example.test/analytics/export?format=xlsx'),async()=>{reads++;return {...personal(),row:undefined};},t);
 assert.equal(empty.status,503);
 assert.equal((await empty.json()).error,t('El informe personal no está disponible.'));
 assert.equal(reads,1);
});
