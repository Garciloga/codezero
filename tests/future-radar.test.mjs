import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {futureRadar} from '../lib/future-radar.ts';

const profile={position_key:'account_manager',version:1,weights:{communication:'high',negotiation:'high',planning:'medium',technical:'low'},expected:{communication:3,negotiation:3,planning:2,technical:2}};
const skill=(key,level,count,name=key)=>({key,name,level,count,expected:null,weight:null});

test('compares verified competencies only, with a target role and transparent evidence counts',()=>{
 const report=futureRadar([skill('communication',3,4),skill('negotiation',2,3),skill('planning',4,2),skill('technical',3,3)],profile);
 assert.equal(report.status,'ready');assert.equal(report.required,4);assert.equal(report.measured,3);
 assert.equal(report.achieved,2);
 assert.deepEqual(report.gaps.map(s=>s.key),['negotiation']);
 assert.deepEqual(report.unmeasured.map(s=>s.key),['planning']);
 assert.equal(report.unmeasured[0].level,null);
});

test('does not infer a deficit from missing evidence or missing target profile',()=>{
 const report=futureRadar([skill('communication',0,0),skill('negotiation',0,3)],profile);
 assert.equal(report.gaps.length,0);assert.equal(report.unmeasured.length,4);
 const missing=futureRadar([skill('communication',4,4)],null);
 assert.equal(missing.status,'no-profile');assert.equal(missing.required,0);
});

test('missing source fails closed, and a zero expected target is not benchmarked',()=>{
 assert.equal(futureRadar(null,profile).status,'unavailable');
 const invalid={...profile,expected:{communication:0,negotiation:5,planning:2},weights:{communication:'high',negotiation:'high',planning:'high'}};
 const report=futureRadar([skill('planning',1,3)],invalid);
 assert.equal(report.required,1);assert.deepEqual(report.gaps.map(s=>s.key),['planning']);
});

test('radar is personal, only reads existing evidence and never writes career decisions',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const page=read('app/radar-profesional/page.tsx');
 const engine=read('lib/future-radar.ts');
 const home=read('app/inicio/orbit-home.tsx');
 assert.match(page,/trainingPerson\(account\.user\.id,org\)/);
 assert.match(page,/eq\('user_id',account\.user\.id\)/);
 assert.match(page,/career_target_title/);
 assert.match(page,/futureRadar\(/);
 assert.match(page,/comparisonSource/);
 assert.match(page,/roleTrainingEnabled\(/);
 assert.match(home,/\/radar-profesional/);
 assert.doesNotMatch(page,/createAdminSupabase|service_role|\.update\(|\.insert\(/);
 assert.doesNotMatch(engine,/probabilityOfPromotion|promotion_rate|predictPromotion\s*\(/);
});
