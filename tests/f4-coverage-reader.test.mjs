import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {COMPETENCIES,DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
import {readTeamCoverage} from '../lib/competency-coverage-reader.ts';
import {LANGUAGE_TAGS} from '../lib/localization/shared.ts';
import {competencyIntelligenceCopy,competencyProvenanceCopy} from '../lib/localization/competency-provenance.ts';

const now=new Date('2026-10-26T12:00:00Z'),profile=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success');
const ev=(u,id,patch={})=>({id:u+id,user_id:u,organization_id:'o',activity_key:id,independent_key:u+id,kind:'deliverable',competency_scores:{communication:3},assistance:'independent',review_source:'manager',observed_at:'2026-10-01T12:00:00Z',critical_errors:[],...patch});
// Query transport fixture only (filters, order, pagination, injected errors); not Postgres/RLS.
function fixture(n=6){
 const people=Array.from({length:n},(_,i)=>'p'+i);
 const tables={
  organization_memberships:[{organization_id:'o',user_id:'leader',active:true,learning_position_key:null},
   ...people.map((u,i)=>({organization_id:'o',user_id:u,active:i!==n-1||n<6,learning_position_key:'customer_success'})),
   {organization_id:'other',user_id:'x',active:true,learning_position_key:'customer_success'}],
  organizations:[{id:'o',active:true}],
  organization_team_members:people.map(u=>({organization_id:'o',team_id:'t1',user_id:u})),
  learning_evidence_history:[...people.slice(0,3).flatMap(u=>['a','b','c'].map(id=>ev(u,id))),...['a','b','c'].map(id=>ev('x',id,{organization_id:'other'}))],
  learning_job_profiles:[{...profile,version:1}],
 };
 const errors=new Set();
 const supabase={from(table){
  const call={filters:[],orders:[],range:null};
  const execute=()=>{if(errors.has(table))return {data:null,error:Error('fail')};
   let rows=tables[table].filter(r=>call.filters.every(([k,v])=>r[k]===v));
   if(call.range)rows=rows.slice(call.range[0],call.range[1]+1);return {data:structuredClone(rows),error:null};};
  const q={select(){return q;},eq(k,v){call.filters.push([k,v]);return q;},order(){return q;},range(a,b){call.range=[a,b];return q;},
   async maybeSingle(){const r=execute();return {...r,data:r.data?.[0]??null};},then(res,rej){return Promise.resolve(execute()).then(res,rej);}};
  return q;}};
 return {tables,errors,people,session:{supabase,user:{id:'leader'},profile:{status:'active'}}};
}
const comm=c=>c.cells.find(x=>x.key==='communication');

test('G13 reader aggregates only authorized active members of the same organization',async()=>{
 const f=fixture(7);
 const c=await readTeamCoverage(f.session,'o',[...f.people,'x'],{},now);
 const cell=comm(c);assert.equal(cell.denominator,6,'inactive excluded, foreign tenant never present');
 assert.equal(cell.metTarget,3);assert.equal(cell.insufficient,3);
 assert.ok(!JSON.stringify(c).includes('"p0"'));
});
test('G13 reader excludes people outside the authorized set instead of counting them as zero',async()=>{
 const f=fixture(7);const c=await readTeamCoverage(f.session,'o',f.people.slice(3),{},now);
 assert.ok(c.cells.every(x=>x.suppressed),'3 authorized active < minimum group');
});
test('G13 reader denies non-members and inactive organizations; fails closed on partial reads',async()=>{
 const f=fixture(7);
 assert.equal(await readTeamCoverage({...f.session,user:{id:'nobody'}},'o',f.people,{},now),null);
 f.tables.organizations[0].active=false;assert.equal(await readTeamCoverage(f.session,'o',f.people,{},now),null);
 const g=fixture(7);g.errors.add('learning_evidence_history');
 await assert.rejects(readTeamCoverage(g.session,'o',g.people,{},now),/COVERAGE_DATA_UNAVAILABLE/);
 assert.ok(!readFileSync('lib/competency-coverage-reader.ts','utf8').includes('createAdminSupabase'));
});

const require=createRequire(import.meta.url);
function load(path){const exports={},code=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function('require','exports',code)(n=>n.endsWith('.css')?{}:n==='../../../lib/localization/shared'?{LANGUAGE_TAGS}:n==='../../../lib/localization/competency-provenance'?{competencyIntelligenceCopy,competencyProvenanceCopy}:require(n),exports);return exports.default;}
const Coverage=load('app/components/enterprise/competency-coverage.tsx');
test('G13 component renders aggregates in four locales and explains suppression',async()=>{
 const f=fixture(7),c=await readTeamCoverage(f.session,'o',f.people,{},now);
 for(const locale of ['es','en','pt','fr']){
  const t=competencyIntelligenceCopy(locale).coverage,html=renderToStaticMarkup(React.createElement(Coverage,{coverage:c,locale}));
  assert.ok(html.includes(t.intro));assert.ok(html.includes(competencyProvenanceCopy(locale).names.communication));
  assert.ok(!html.includes('p0'));assert.equal(Object.keys(competencyIntelligenceCopy(locale).levels).length,5);
 }
 const small=await readTeamCoverage(fixture(4).session,'o',fixture(4).people,{},now);
 const html=renderToStaticMarkup(React.createElement(Coverage,{coverage:small,locale:'es'}));
 assert.ok(html.includes(competencyIntelligenceCopy('es').coverage.suppressed));assert.ok(!/\b0\s*%/.test(html));
 assert.equal(Object.keys(COMPETENCIES).length,c.cells.length);
});
test('G13 series: one authorized read, comparable as-of periods in chronological order',async()=>{
 const {readTeamCoverageSeries}=await import('../lib/competency-coverage-reader.ts');
 const f=fixture(7),s=await readTeamCoverageSeries(f.session,'o',f.people,{},[now,new Date('2026-09-01T00:00:00Z')]);
 assert.deepEqual(s.map(p=>p.at),['2026-09-01T00:00:00.000Z',now.toISOString()]);
 assert.equal(comm(s[0].coverage).metTarget,0);assert.equal(comm(s[1].coverage).metTarget,3);
 assert.equal(comm(s[0].coverage).denominator,comm(s[1].coverage).denominator);
 assert.equal(await readTeamCoverageSeries(f.session,'o',f.people,{},[new Date('x')]),null);
});
