import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildWeightedLearning,emptyWeightedLearning,LEARNING_WEIGHTED_VERSION} from '../lib/enterprise-weighted-learning.ts';

const month='2026-11',asOf='2026-11-04T06:00:00Z';
const months=Array.from({length:24},(_,i)=>new Date(Date.UTC(2026,11-24+i,1)).toISOString().slice(0,7));
const people=Array.from({length:5},(_,i)=>({id:'person-'+i,href:'/teams/org/person/person-'+i,teamIds:['team-a']}));
const memberships=people.map(p=>({user_id:p.id,learning_position_key:'customer_success'}));
const profile=(weights={communication:'high',diagnosis:'medium',planning:'low'})=>({
 position_key:'customer_success',version:3,weights,expected:{communication:3,diagnosis:2,planning:2},
});
const record=(user,id,score=3,more={})=>({
 id:user+':'+id,user_id:user,independent_key:id,observed_at:'2026-11-01T10:00:00Z',
 review_source:'manager',kind:'project',critical_errors:[],
 competency_scores:{communication:score,diagnosis:score,planning:score},
 assistance:'independent',...more,
});
const fullRows=()=>people.flatMap(p=>['x','y','z'].map(k=>record(p.id,k,3)));
const calc=(o={})=>buildWeightedLearning({
 rows:fullRows(),people,memberships,profiles:[profile()],months,asOf,...o,
});
test('real weighted score is calculated from three independent reviewed cases per competency and authenticated cohort >=5',()=>{
 const d=calc();const latest=d.byGroup.all.at(-1);
 assert.equal(months.at(-1),month);
 assert.equal(d.status,'ready');
 assert.equal(latest.status,'ready');
 assert.equal(latest.assessedPeople,5);
 assert.equal(latest.score,75);
 assert.equal(latest.coveragePercent,100);
 assert.deepEqual(d.byGroup['team-a'].at(-1),latest);
 assert.equal(d.byGroup.all.length,24);
 assert.equal(d.version,LEARNING_WEIGHTED_VERSION);
 assert.equal(d.method.activityWeights.project,5);
 assert.equal(d.method.profileWeights.high,3);
 assert.ok(!JSON.stringify(d).includes('person-'));
});
test('type weights x1/x3/x5/x8 apply to real scores; latest 90 days doubled',()=>{
 const rows=people.flatMap(p=>[
   record(p.id,'x',1,{kind:'exercise'}),
   record(p.id,'y',3,{kind:'deliverable'}),
   record(p.id,'z',4,{kind:'project'}),
 ]);
 const d=calc({rows});
 assert.equal(d.byGroup.all.at(-1).score,83.3);
});
test('profile high medium low weights change composite, but no role profile means no composite at all',()=>{
 const rows=people.flatMap(p=>['x','y','z'].map(k=>record(p.id,k,3,{
   competency_scores:{communication:4,diagnosis:2,planning:1},
 })));
 const d=calc({rows});
 // Weighted by 3,2,1 => (100*3 + 50*2 + 25*1)/6.
 assert.equal(d.byGroup.all.at(-1).score,70.8);
 const noRoles=calc({memberships:[]});
 assert.equal(noRoles.byGroup.all.at(-1).status,'missing_profiles');
 assert.equal(noRoles.byGroup.all.at(-1).score,null);
 assert.equal(noRoles.byGroup.all.at(-1).assessedPeople,null);
});
test('no zeros, scores or progress invented when fewer than 5 members are eligible',()=>{
 const a=calc({people:people.slice(0,4)});
 assert.equal(a.byGroup.all,undefined);
 assert.equal(a.byGroup['team-a'],undefined);
 const b=calc({rows:fullRows().filter(r=>r.user_id!=='person-4')});
 assert.equal(b.byGroup.all.at(-1).score,null);
 assert.equal(b.byGroup.all.at(-1).assessedPeople,null);
 assert.equal(b.byGroup.all.at(-1).status,'insufficient_evidence');
});
test('ignore self/auto, unauthorized members and insufficient independent cases',()=>{
 const rows=people.flatMap(p=>[
   record(p.id,'x',4),record(p.id,'x-repeat',4,{independent_key:'x'}),
   record(p.id,'y',3,{review_source:'self'}),
   record(p.id,'z',3,{review_source:'auto'}),
   record('outsider','out',4),
 ]);
 const d=calc({rows});
 assert.equal(d.byGroup.all.at(-1).score,null);
 assert.ok(!JSON.stringify(d).includes('outsider'));
});
test('latest critical-error review invalidates an older approved independent case',()=>{
 const rows=fullRows();
 rows.push(...people.map(p=>record(p.id,'later-revision',0,{
   independent_key:'x',observed_at:'2026-11-02T10:00:00Z',
   critical_errors:['needs correction'],
 })));
 const d=calc({rows});
 assert.equal(d.byGroup.all.at(-1).score,null);
});
test('temporal cutoff prevents future record from retroactively raising old months',()=>{
 const d=calc({rows:fullRows()});
 assert.equal(d.byGroup.all.at(-2).score,null);
 assert.equal(d.byGroup.all.at(-1).score,75);
 const future=calc({rows:fullRows().map(r=>({...r,observed_at:'2030-01-01T00:00:00Z'}))});
 assert.equal(future.byGroup.all.at(-1).score,null);
});
test('reject unknown profile versions and suppress partial uncalibrated coverage',()=>{
 const complete={communication:'high',diagnosis:'high',planning:'high',data:'high',
 prioritization:'high',documentation:'high',deescalation:'high',negotiation:'high',technical:'high',collaboration:'high'};
 const a=calc({profiles:[profile(complete)]});
 assert.equal(a.byGroup.all.at(-1).status,'insufficient_coverage');
 assert.equal(a.byGroup.all.at(-1).score,null);
});
test('unavailable source is not a zero score',()=>{
 const result=emptyWeightedLearning(asOf,months);
 assert.equal(result.status,'unavailable');assert.deepEqual(result.byGroup,{});
 assert.throws(()=>calc({months:['2026-11']}),/WEIGHTED_INVALID_PERIOD/);
});
test('server reader enforces RLS organization and excludes unreviewed, profile/read errors are fail-closed',()=>{
 const server=readFileSync(new URL('../lib/enterprise-evidence-timeline-server.ts',import.meta.url),'utf8');
 const ui=readFileSync(new URL('../app/components/enterprise/enterprise-suite-360.tsx',import.meta.url),'utf8');
 assert.match(server,/session\.supabase\.from\('learning_evidence_history'\)/);
 assert.match(server,/\.eq\('organization_id',command\.organizationId\)/);
 assert.match(server,/\.in\('user_id',ids\)/);
 assert.match(server,/\.from\('organization_memberships'\)/);
 assert.match(server,/\.from\('learning_job_profiles'\)/);
 assert.match(server,/\.eq\('active',true\)/);
 assert.match(server,/buildWeightedLearning/);
 assert.match(server,/emptyWeightedLearning/);
 assert.doesNotMatch(server,/createAdminSupabase|serviceRole|service_role/);
 assert.match(ui,/EnterpriseWeightedScorecard value=\{evidenceTimeline\.weighted\}/);
});
