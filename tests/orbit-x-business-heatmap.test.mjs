import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateReport} from '../lib/business-intelligence/engine.mjs';
import {orbitBusinessView} from '../lib/orbit-bi-view.ts';
import {organizationActivityHeatmap} from '../lib/orbit-business-heatmap.ts';

const org='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const from='2026-10-06',to='2026-10-10';
const make=(values)=>{
 const rows=values.flatMap(([day,value])=>value===null?[]:[{
  organization_id:org,day,metric:'activity_events',segment:'overall',value
 }]);
 const report=generateReport(rows,{organizationId:org,from,to,source:'live'});
 return orbitBusinessView(report,org);
};
const daily=[
 ['2026-10-06',null],['2026-10-07',0],['2026-10-08',2],
 ['2026-10-09',6],['2026-10-10',12]
];

test('heatmap reuses authorized whole-company daily trend without private events',()=>{
 const data=make(daily);
 assert.ok(data);
 const projection=organizationActivityHeatmap(data);
 assert.ok(projection);
 assert.equal(projection.observedDays,4);
 assert.deepEqual(projection.cells,[
  {day:'2026-10-06',level:null},
  {day:'2026-10-07',level:0},
  {day:'2026-10-08',level:1},
  {day:'2026-10-09',level:2},
  {day:'2026-10-10',level:4},
 ]);
 assert.ok(!JSON.stringify(projection).includes(org));
 assert.ok(!JSON.stringify(projection).includes('user_id'));
 assert.ok(!JSON.stringify(projection).includes('team_id'));
 assert.ok(!JSON.stringify(projection).includes('segment'));
 assert.ok(!JSON.stringify(projection).includes('value'));
});
test('unknown activity never becomes zero, and zero events remain measurable',()=>{
 const empty=make(daily.map(([day])=>[day,null]));
 const zero=make(daily.map(([day])=>[day,0]));
 assert.deepEqual(organizationActivityHeatmap(empty).cells.map(x=>x.level),[null,null,null,null,null]);
 assert.equal(organizationActivityHeatmap(empty).observedDays,0);
 assert.deepEqual(organizationActivityHeatmap(zero).cells.map(x=>x.level),[0,0,0,0,0]);
 assert.equal(organizationActivityHeatmap(zero).observedDays,5);
});
test('relative bands do not pretend to compare absolute magnitude across periods',()=>{
 const original=organizationActivityHeatmap(make(daily));
 const doubled=organizationActivityHeatmap(make(daily.map(([day,v])=>[day,v===null?null:v*2])));
 assert.deepEqual(original,doubled);
});
test('strict UTC day sequence and invalid facts fail closed instead of drawing misleading cells',()=>{
 const data=make(daily);
 assert.equal(organizationActivityHeatmap({...data,period:{...data.period,to:'2026-10-11'}}),null,
  'a stale ending date must never be rendered with a valid-looking trend');
 assert.equal(organizationActivityHeatmap({...data,period:{...data.period,from:'2026-10-07'}}),null);
 assert.equal(organizationActivityHeatmap({...data,period:{...data.period,from:'2026-02-30'}}),null);
 assert.equal(organizationActivityHeatmap({...data,period:{...data.period,to:'2026-13-10'}}),null);
 assert.equal(organizationActivityHeatmap({...data,period:{...data.period,from:'0000-10-06'}}),null);
 assert.equal(organizationActivityHeatmap({...data,period:{...data.period,days:181}}),null);
 assert.equal(organizationActivityHeatmap({...data,trend:data.trend.slice(1)}),null);
 assert.equal(organizationActivityHeatmap({...data,trend:[data.trend[1],data.trend[0],...data.trend.slice(2)]}),null);
 assert.equal(organizationActivityHeatmap({...data,trend:[...data.trend.slice(0,4),{...data.trend[4],day:'2026-10-11'}]}),null);
 const tampered={...data,trend:data.trend.map((v,i)=>i===2
  ?{...v,values:{...v.values,activity_events:Number.POSITIVE_INFINITY}}:v)};
 assert.equal(organizationActivityHeatmap(tampered).cells[2].level,null);
});
test('heatmap remains accessible, translated, responsive and restricted to Trends',()=>{
 const component=readFileSync('app/components/orbit-business-heatmap.tsx','utf8');
 const panel=readFileSync('app/components/orbit-business-panel.tsx','utf8');
 const css=readFileSync('app/components/orbit-surface.module.css','utf8');
 const projection=readFileSync('lib/orbit-business-heatmap.ts','utf8');
 assert.match(panel,/section==='trends'&&<OrbitBusinessHeatmap data=\{data\}\/>/);
 assert.match(component,/organizationActivityHeatmap\(data\)/);
 assert.match(component,/<ul className=\{styles\.organizationHeatmapGrid\}/);
 assert.match(component,/role="region" tabIndex=\{0\}/,'horizontal grid must be keyboard-scrollable');
 assert.match(component,/const mondayOffset=\(new Date\(heatmap\.cells\[0\]\.day/);
 assert.match(component,/style=\{\{gridColumn:Math\.floor\(slot\/7\)\+1,gridRow:slot%7\+1\}\}/);
 assert.match(css,/\.organizationHeatmapGrid\{display:grid;grid-template-rows:repeat\(7/);
 assert.match(css,/\.organizationHeatmapViewport\{max-width:100%;overflow-x:auto/);
 assert.match(css,/\.organizationHeatmapViewport:focus-visible\{/);

 assert.match(component,/<time dateTime=\{cell\.day\}>/);
 assert.match(component,/data-level=\{cell\.level===null\?'missing':cell\.level\}/);
 assert.match(component,/await serverTranslator\(\)/);
 assert.match(component,/heatmap\.observedDays===0/);
 assert.match(component,/role="status"/);
 assert.match(component,/No hay observaciones de actividad para este periodo/);

 assert.match(css,/\.organizationHeatmapCell\[data-level='missing'\]/);
 assert.match(css,/@media\(max-width:640px\)\{[\s\S]*?\.organizationHeatmapGrid\{/);
 assert.doesNotMatch(component+projection,/fetch\(|\.rpc\(|createAdminSupabase|service_role|\.observations|teamMembers|decisionNodes/);
 const keys=['Mapa de calor de actividad empresarial','Intensidad relativa de eventos diarios de toda la organización, sin desglose por equipos ni personas.',
  'Días con observación:','Un día sin observación no se interpreta como cero eventos.',
  'Actividad diaria en el periodo UTC',
  'La escala es relativa al periodo seleccionado; no permite comparar intensidades entre periodos ni medir competencias profesionales.',
  'Sin observación','Sin eventos','Actividad baja','Actividad moderada','Actividad alta','Actividad máxima',
  'No hay observaciones de actividad para este periodo. No se dibuja una intensidad ficticia.',
  'Cada columna representa una semana; las filas van de lunes a domingo.'];
 for(const locale of ['en','pt','fr']){
  const dict=JSON.parse(readFileSync('lib/localization/'+locale+'-client-extension.json','utf8'));
  for(const key of keys)assert.ok(typeof dict[key]==='string'&&dict[key].trim(),locale+': '+key);
 }
});

test('seven-row calendar aligns UTC weekdays across new years and leap days',()=>{
 const positions=(day,days)=>{
  const mondayOffset=(new Date(day+'T00:00:00.000Z').getUTCDay()+6)%7;
  return Array.from({length:days},(_,index)=>{
   const slot=mondayOffset+index;
   return {column:Math.floor(slot/7)+1,row:slot%7+1};
  });
 };
 assert.deepEqual(positions('2026-10-05',8),[
  {column:1,row:1},{column:1,row:2},{column:1,row:3},{column:1,row:4},
  {column:1,row:5},{column:1,row:6},{column:1,row:7},{column:2,row:1}
 ]);
 assert.deepEqual(positions('2026-10-06',2),[{column:1,row:2},{column:1,row:3}]);
 assert.deepEqual(positions('2024-02-29',4),[
  {column:1,row:4},{column:1,row:5},{column:1,row:6},{column:1,row:7}
 ]);
 assert.deepEqual(positions('2025-12-31',3),[
  {column:1,row:3},{column:1,row:4},{column:1,row:5}
 ]);
 const long=positions('2026-10-05',180);
 assert.ok(long.length===180&&Math.max(...long.map(p=>p.row))===7);
 assert.equal(long.at(-1).column,26,'180 days should occupy just 26 weeks, not 180 vertical rows');
});
