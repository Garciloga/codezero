import test from 'node:test';
import assert from 'node:assert/strict';
import {personalActivityCharts,personalMobility,destinationMobility,parseOrbitAnalyticsQuery,csvCell,personalAnalyticsCsv} from '../lib/orbit-analytics-view.ts';
import {chartObservations,chartPath} from '../lib/orbit-analytics.ts';
import {personalReportResponse,OrbitReportError} from '../lib/orbit-report.ts';

const row=()=>({total:3,completed:1,percent:33,tasks:[{activity_key:'a',competency:'communication'},{activity_key:'b',competency:'communication'},{activity_key:'c',competency:'custom'}],pending:[{activity_key:'b'},{activity_key:'c'}],competencies:[{key:'communication',name:'Comunicación',level:3,count:3,expected:3}]});
test('assignment visuals preserve the canonical counts and include unclassified work',()=>{
 const result=personalActivityCharts(row(),true);
 assert.deepEqual(result.parts.map(p=>p.value),[1,2]);assert.equal(result.total,3);
 assert.deepEqual(result.groups,[{key:'communication',label:'Comunicación',completed:1,pending:1},{key:'unclassified',label:'Sin clasificación canónica',completed:0,pending:1}]);
 assert.equal(result.groups.reduce((sum,g)=>sum+g.completed+g.pending,0),result.total);
});
test('missing and inconsistent assignment data never produce fictional zero or a false split',()=>{
 assert.equal(personalActivityCharts(undefined,true),null);assert.equal(personalActivityCharts(row(),false),null);
 assert.equal(personalActivityCharts({...row(),completed:4},true),null);
 assert.equal(personalActivityCharts({...row(),pending:[]},true).groups,null);
 assert.equal(personalActivityCharts({...row(),pending:[{activity_key:'not-assigned'},{activity_key:'b'}]},true).groups,null);
 assert.deepEqual(personalActivityCharts({total:0,completed:0,tasks:[],pending:[],competencies:[]},true),{parts:[{key:'completed',label:'Completadas',value:0},{key:'pending',label:'Pendientes',value:0}],total:0,groups:[]});
});
test('mobility keeps absence of evidence separate from a measured development gap',()=>{
 const cells=[{key:'a',name:'A',expected:3,level:3,count:3},{key:'b',name:'B',expected:3,level:1,count:4},{key:'c',name:'C',expected:0,level:0,count:0},{key:'d',name:'D',expected:null,level:3,count:4}];
 const result=personalMobility(cells,true);assert.deepEqual([result.met,result.gaps,result.unknown,result.targets.length],[1,1,1,3]);
 assert.equal(result.targets[1].gap,2);assert.equal(result.targets[2].gap,null);
 assert.equal(personalMobility(cells,false),null);
 assert.equal(personalMobility([{...cells[0],count:Infinity}],true).unknown,1);
});
test('personal filters reject repeated, arbitrary and unsafe corporate segmentation',()=>{
 assert.deepEqual(parseOrbitAnalyticsQuery({periodo:'30',competencia:'communication'}),{period:'30',company:'',team:'',program:'',competency:'communication'});
 for(const query of [{periodo:['30','90']},{user_id:'other'},{periodo:'999'},{equipo:'invalid'},{programa:'../admin'},{empresa:'00000000-0000-4000-8000-000000000001',competencia:'data'}])assert.throws(()=>parseOrbitAnalyticsQuery(query));
 assert.equal(parseOrbitAnalyticsQuery({equipo:'00000000-0000-4000-8000-000000000001'}).team,'00000000-0000-4000-8000-000000000001');
});
test('CSV neutralizes formulas, escapes quotes, keeps numeric negatives and distinguishes missing values',()=>{
 for(const text of ['=HYPERLINK("x")','+SUM(A1)',' -1+1','@SUM(A1)','\t=1','\ufeff=1'])assert.ok(csvCell(text).startsWith('"\''));
 assert.equal(csvCell('a,"b"'),'"a,""b"""');assert.equal(csvCell(-2),'-2');assert.equal(csvCell(null),'');assert.equal(csvCell(NaN),'');
 const csv=personalAnalyticsCsv({readAt:'2026-10-28',progressAvailable:false,evidenceAvailable:true,row:{...row(),privateReason:'DO_NOT_EXPORT',competencies:[{name:'=2+2',level:4,count:1,expected:3}]}});
 assert.ok(csv.includes('"Actividades asignadas",\r\n'));assert.ok(csv.includes('"\'=2+2",,1,3'));
 assert.ok(!csv.includes('DO_NOT_EXPORT'));assert.ok(csv.startsWith('\ufeff'));
});
test('export rejects caller identity, duplicate filters and corporate scopes before invoking a reader',async()=>{
 let calls=0;const read=async()=>{calls++;throw Error('must not run');};
 for(const query of ['user_id=other','periodo=30&periodo=90','empresa=00000000-0000-4000-8000-000000000001']){
  const response=await personalReportResponse(new URL('https://example.test/analytics/export?'+query),read);assert.equal(response.status,400);
 }assert.equal(calls,0);
});
test('export uses private headers, reports auth/read failures and returns only the supplied personal snapshot',async()=>{
 const url=new URL('https://example.test/analytics/export?periodo=90');
 for(const status of [401,403,503]){const response=await personalReportResponse(url,async()=>{throw new OrbitReportError(status);});assert.equal(response.status,status);assert.equal(response.headers.get('cache-control'),'private, no-store, max-age=0');}
 const response=await personalReportResponse(url,async filters=>{assert.equal(filters.period,'90');assert.ok(!('user_id' in filters));return {readAt:'2026-10-28',progressAvailable:true,evidenceAvailable:true,row:row()};});
 assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/csv/);assert.match(response.headers.get('content-disposition'),/attachment/);assert.ok((await response.text()).includes('Comunicación'));
});

test('destination explorer compares only existing personal evidence against editorial targets',()=>{
 const cells=[
  {key:'communication',name:'Comunicación',expected:2,level:3,count:3},
  {key:'diagnosis',name:'Diagnóstico',expected:2,level:1,count:4},
  {key:'data',name:'Datos',expected:2,level:0,count:0},
 ];
 const editorial={communication:4,diagnosis:3,data:0};
 const baseline=destinationMobility(cells,null,true);
 const target=destinationMobility(cells,editorial,true);
 assert.deepEqual([baseline.met,baseline.gaps,baseline.unknown],[1,1,1]);
 assert.deepEqual([target.met,target.gaps,target.unknown],[0,2,1]);
 assert.deepEqual(target.targets.map(c=>c.gap),[1,2,null]);
 assert.equal(cells[0].expected,2,'comparison must never mutate the assigned targets');
 assert.equal(cells[0].level,3,'personal observations must not be recalculated');
 assert.equal(destinationMobility(cells,editorial,false),null,'unavailable evidence never becomes a zero');
});
test('destination comparison does not fabricate targets for unknown or filtered competencies',()=>{
 const cells=[{key:'custom',name:'No catalogada',expected:3,level:3,count:3},{key:'communication',name:'Comunicación',expected:2,level:2,count:3}];
 const target=destinationMobility(cells,{communication:3},true);
 assert.equal(target.targets.length,1);
 assert.equal(target.targets[0].key,'communication');
 assert.equal(target.targets[0].gap,1);
 assert.equal(destinationMobility([], {communication:3},true).targets.length,0);
 assert.equal(destinationMobility([{key:'communication',name:'Comunicación',expected:2,level:0,count:1}],{communication:0},true).unknown,1);
});

test('chart projections keep valid zeros but never plot invalid or negative observations',()=>{
 const source=[
  {label:'valid-zero',value:0},{label:'valid-high',value:4},
  {label:'missing',value:null},{label:'not-a-number',value:NaN},
  {label:'positive-infinity',value:Infinity},{label:'negative-infinity',value:-Infinity},
  {label:'negative',value:-2},{label:'valid-after-gap',value:2},
 ];
 const before=source.map(p=>p.value);
 const projected=chartObservations(source);
 assert.deepEqual(projected.map(p=>p.value),[0,4,null,null,null,null,null,2]);
 assert.ok(Number.isNaN(source[3].value),'source observations must not be mutated');
 assert.deepEqual(source.map(p=>p.value),before);
 const path=chartPath(projected.map(p=>p.value),4);
 assert.ok(!/NaN|Infinity/.test(path));
 assert.equal((path.match(/M /g)??[]).length,2,'missing observations must break the line');
 assert.equal((path.match(/L /g)??[]).length,1,'only adjacent valid readings connect');
 assert.deepEqual(chartObservations([{label:'negative',value:-1}]),[{label:'negative',value:null}]);
});

test('destination explorer converts missing editorial targets into null rather than undefined',()=>{
 const cells=[{key:'communication',name:'Comunicación',expected:3,level:3,count:3},{key:'data',name:'Datos',expected:2,level:2,count:3}];
 const editorial={communication:undefined,data:4};
 const result=destinationMobility(cells,editorial,true);
 assert.deepEqual(result.targets.map(c=>({key:c.key,expected:c.expected})),[{key:'data',expected:4}]);
 assert.equal(cells[0].expected,3,'assigned targets remain unchanged');
 assert.equal(result.gaps,1);
});
