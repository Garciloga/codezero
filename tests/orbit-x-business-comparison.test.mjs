import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateReport} from '../lib/business-intelligence/engine.mjs';
import {orbitBusinessView} from '../lib/orbit-bi-view.ts';
import {organizationComparisonRows,ORGANIZATION_COMPARISON_KEYS} from '../lib/orbit-business-comparison.ts';

const org='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const metrics=['daily_active_users','registered_users','activity_events','active_employees'];
const values={
 '2026-10-01':[10,20,5,2],
 '2026-10-02':[20,40,7,3]
};
const samples=()=>Object.entries(values).flatMap(([day,vs])=>metrics.map((metric,index)=>({
 organization_id:org,day,segment:'overall',metric,value:vs[index]
})));
const view=(rows=samples())=>orbitBusinessView(generateReport(rows,{
 organizationId:org,from:'2026-10-02',to:'2026-10-02',source:'live'
}),org);

test('two-period company comparison uses four canonical aggregate metrics, not group rows',()=>{
 const data=view();
 assert.ok(data,'only approved whole-organization contract accepted');
 assert.equal(data.period.previousFrom,'2026-10-01');
 const compared=organizationComparisonRows(data);
 assert.deepEqual(compared.map(x=>x.key),[...ORGANIZATION_COMPARISON_KEYS]);
 assert.deepEqual(compared.map(x=>x.current),[20,40,7,3]);
 assert.deepEqual(compared.map(x=>x.previous),[10,20,5,2]);
 assert.deepEqual(compared.map(x=>x.changePct),[100,100,40,50]);
 assert.ok(compared.every(x=>x.comparisonStatus==='valid'));
 const serialized=JSON.stringify(compared);
 assert.ok(!serialized.includes(org));
 assert.ok(!serialized.includes('organizationId'));
 assert.ok(!serialized.includes('observations'));
 assert.ok(!serialized.includes('user_id'));
 assert.ok(!serialized.includes('team_id'));
});
test('whole-organization comparison refuses unauthorized source and tenant and never invents unavailable ratios',()=>{
 const live=generateReport(samples(),{organizationId:org,from:'2026-10-02',to:'2026-10-02',source:'live'});
 assert.equal(orbitBusinessView(live,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),null);
 assert.equal(orbitBusinessView({...live,source:'simulated'},org),null);
 assert.equal(orbitBusinessView({...live,selectedSegment:'team_1'},org),null);
 const data=view();
 assert.ok(data);
 const changed={...data,measures:data.measures.map(m=>m.key==='activity_events'
  ?{...m,status:'missing_previous',previous:null,change:88}:m)};
 const compared=organizationComparisonRows(changed);
 assert.equal(compared[2].previous,null);
 assert.equal(compared[2].changePct,null,'missing baseline never yields an arbitrary percentage');
 // Defensive display check: even if a stale source marks bad ratios
 // "valid", zero denominators and impossible losses never show a delta.
 const invalidRatios=[{previous:0,change:100},{previous:2,change:-101},
  {previous:2,change:Number.POSITIVE_INFINITY}];
 const reasons=['zero_baseline','unsafe_ratio','unsafe_ratio'];
 for(const [index,ratio] of invalidRatios.entries()){
  const tampered={...data,measures:data.measures.map(m=>m.key==='activity_events'
   ?{...m,status:'valid',...ratio}:m)};
  const current=organizationComparisonRows(tampered)[2];
  assert.equal(current.changePct,null);
  assert.equal(current.comparisonStatus,reasons[index],
   'an unavailable variation must never be labelled Comparable');
 }
 const noCurrent={...data,measures:data.measures.map(m=>m.key==='activity_events'
  ?{...m,status:'valid',value:null,change:50}:m)};
 assert.equal(organizationComparisonRows(noCurrent)[2].comparisonStatus,'missing_current');
 const bad={...data,measures:[...data.measures,{...data.measures[0],key:'user_private_data'}]};
 assert.deepEqual(organizationComparisonRows(bad),[]);
 assert.deepEqual(organizationComparisonRows({...data,measures:data.measures.slice(0,3)}),[]);
 assert.deepEqual(organizationComparisonRows({...data,measures:[...data.measures.slice(0,3),data.measures[0]]}),[]);
});
test('overview and trends share honest BI comparison reasons on invalid upstream data',()=>{
 const original=generateReport(samples(),{organizationId:org,from:'2026-10-02',to:'2026-10-02',source:'live'});
 const variants=[
  [{previous:0,changePct:100,comparisonStatus:'valid'},'zero_baseline'],
  [{previous:3,changePct:-150,comparisonStatus:'valid'},'unsafe_ratio'],
  [{previous:3,changePct:Infinity,comparisonStatus:'valid'},'unsafe_ratio'],
  [{previous:null,changePct:40,comparisonStatus:'valid'},'missing_previous'],
  [{value:null,changePct:40,comparisonStatus:'valid'},'missing_current'],
 ];
 for(const [edit,expected] of variants){
  const tampered={...original,measures:original.measures.map(m=>m.key==='activity_events'
   ?{...m,...edit}:m)};
  const safe=orbitBusinessView(tampered,org);
  assert.ok(safe);
  assert.equal(safe.measures[2].status,expected);
  assert.equal(safe.measures[2].change,null);
  const compared=organizationComparisonRows(safe)[2];
  assert.equal(compared.comparisonStatus,expected);
  assert.equal(compared.changePct,null);
 }
 const valid=orbitBusinessView(original,org);
 assert.equal(valid.measures[2].status,'valid');
 assert.equal(valid.measures[2].change,40);
});

test('corporate comparisons remain presentation only and are shown on Trends',()=>{
 const table=readFileSync('app/components/orbit-business-comparison.tsx','utf8');
 const panel=readFileSync('app/components/orbit-business-panel.tsx','utf8');
 const logic=readFileSync('lib/orbit-business-comparison.ts','utf8');
 assert.match(panel,/section==='trends'&&<OrbitBusinessComparison data=\{data\} locale=\{locale\}/);
 assert.match(table,/organizationComparisonRows\(data\)/);
 assert.match(table,/await serverTranslator\(\)/,'comparison locale must come from server session');
 assert.match(table,/const comparable=rows\.filter\(row=>row\.changePct!==null\)\.length/);
 assert.match(table,/coverage\(row\.previousCoverage\)/);
 assert.match(table,/coverage\(row\.currentCoverage\)/);
 assert.match(table,/<th scope="col">/);
 assert.match(table,/<th scope="row">/);
 assert.match(table,/BI_COMPARISON_REASONS\[row\.comparisonStatus\]/);
 assert.doesNotMatch(logic+table,/createAdminSupabase|service_role|\.rpc\(|\.from\(['"]|fetch\(/);
 assert.doesNotMatch(logic+table,/\b(?:data|report|metric)\.(?:observations|teamMembers|decisionNodes)\b/);
 const newLabels=['Comparativa empresarial autorizada','Comparativa organizacional · dos periodos UTC',
  'Únicamente indicadores de toda la organización, sin equipos, cohortes ni personas. La variación se muestra solo cuando la fuente considera comparables ambos periodos.',
  'Ventana anterior:','Ventana actual:','Indicador','Unidad','Periodo anterior','Periodo actual',
  'Variación','Estado','días','Sin datos',
  '«Sin datos» no equivale a cero. Las fotografías de personas no se acumulan entre días y estas cifras no acreditan competencias profesionales.',
  'Comparable','Sin datos actuales','Sin datos anteriores','Corte actual desactualizado',
  'Corte anterior desactualizado','Base anterior igual a cero',
  'Variación fuera del rango de precisión seguro',
  'Indicadores con variación comparable:',
  'Las comparaciones no disponibles muestran su motivo; nunca se sustituyen por cero.',
  'Sin cobertura disponible'];
 for(const locale of ['en','pt','fr']){
  const dict=JSON.parse(readFileSync('lib/localization/'+locale+'-client-extension.json','utf8'));
  for(const key of newLabels)assert.ok(typeof dict[key]==='string'&&dict[key].trim(),locale+': '+key);
 }
});

test('company comparison is readable on mobile without creating a new tenant-data scope',()=>{
 const component=readFileSync('app/components/orbit-business-comparison.tsx','utf8');
 const css=readFileSync('app/components/orbit-surface.module.css','utf8');
 assert.equal((component.match(/organizationComparisonRows\(data\)/g)??[]).length,1,
  'desktop and mobile must reuse one authorized aggregate projection');
 assert.equal((component.match(/rows\.map\(row=>/g)??[]).length,2,
  'render the same four canonical rows once per visual layout');
 assert.match(component,/styles\.comparisonDesktop/);
 assert.match(component,/styles\.comparisonMobileCards/);
 assert.match(component,/styles\.comparisonMobilePeriod/);
 assert.match(component,/<ul className=\{styles\.comparisonMobileCards\}/);
 assert.match(component,/<dl className=\{styles\.comparisonCardMetrics\}>/);
 assert.match(component,/<dt>\{t\('Periodo actual'\)\}<\/dt>/);
 assert.match(component,/<dt>\{t\('Periodo anterior'\)\}<\/dt>/);
 assert.match(component,/data-available=\{row\.changePct!==null\}/);
 assert.match(component,/t\(BI_COMPARISON_REASONS\[row\.comparisonStatus\]\)/);
 assert.match(component,/coverage\(row\.currentCoverage\)/);
 assert.match(component,/coverage\(row\.previousCoverage\)/);
 assert.match(css,/@media\(max-width:640px\)\{[\s\S]*?\.comparisonDesktop\{display:none\}/);
 assert.match(css,/\.comparisonMobileCards\{display:grid/);
 assert.match(css,/@media print\{[\s\S]*?\.comparisonDesktop\{display:block!important\}/);
 assert.doesNotMatch(component,/use client|fetch\(|createAdminSupabase|service_role|dangerouslySetInnerHTML/);
 assert.doesNotMatch(component,/team_id|user_id|decisionNodes|\.observations/);
});
