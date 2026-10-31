import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {collaborationSummary} from '../lib/evolution/cooperative-mission.ts';
import {cooperativeMissionReview} from '../lib/evolution/mission-review.ts';
import {missionReviewCopy} from '../lib/evolution/mission-review-copy.ts';
const c=(sequence,role,triggered=[])=>({sequence,userId:'subject-'+role,fictionalActorId:role,nodeId:'scene-'+sequence,choiceId:'decision',requestId:'request-'+sequence,metricChanges:{trust:sequence},triggered});
test('descriptive review reuses fictional roles, never exposes the actual employees',()=>{
 const collab=collaborationSummary([c(1,'negotiator'),c(2,'support',['1-0']),c(3,'negotiator')],['negotiator','support']);
 const v=cooperativeMissionReview(collab);
 assert.deepEqual(v,{decisions:3,assignedRoles:2,participatingRoles:2,handoffs:2,crossRoleConsequences:1,recommendation:'reflect'});
 assert.ok(!JSON.stringify(v).includes('subject-'));
 assert.ok(!JSON.stringify(v).includes('request-'));
});
test('absent fictional roles produce a coverage recommendation, not an employee rating',()=>{
 const a=collaborationSummary([c(1,'negotiator')],['negotiator','support']);
 const x=cooperativeMissionReview(a);
 assert.equal(x.recommendation,'role-coverage');
 assert.equal(x.participatingRoles,1);
 assert.equal(x.assignedRoles,2);
});
test('handoffs and delayed cross-role causality have distinct coaching paths',()=>{
 const noHandoff=collaborationSummary([c(1,'support'),c(2,'support')],['support','negotiator']);
 const h=cooperativeMissionReview(noHandoff);
 assert.equal(h.recommendation,'role-coverage');
 const allActiveNoHandoff={...noHandoff,roles:[{role:'support',decisions:1,metricChanges:{}},{role:'negotiator',decisions:1,metricChanges:{}}],silentRoles:[]};
 assert.equal(cooperativeMissionReview(allActiveNoHandoff).recommendation,'handoff');
 const noConsequences={...allActiveNoHandoff,handoffs:1};
 assert.equal(cooperativeMissionReview(noConsequences).recommendation,'cross-role');
 const single={...noHandoff,roles:[{role:'support',decisions:2,metricChanges:{}}],silentRoles:[]};
 assert.equal(cooperativeMissionReview(single).recommendation,'reflect');
});
test('empty mission and tampered / identifying payloads fail closed',()=>{
 const zero=cooperativeMissionReview(collaborationSummary([],['support']));
 assert.equal(zero.recommendation,'start');
 const bad=collaborationSummary([c(1,'support')],['support']);
 assert.throws(()=>cooperativeMissionReview({...bad,guarantees:{...bad.guarantees,userIds:true}}),/INVALID_MISSION_REVIEW/);
 assert.throws(()=>cooperativeMissionReview({...bad,roles:[{role:'support',decisions:200,metricChanges:{}}]}),/INVALID_MISSION_REVIEW/);
});
test('coaching text exists in four languages with no employment scoring',()=>{
 for(const locale of ['es','en','pt','fr'])for(const why of ['start','role-coverage','handoff','cross-role','reflect']){
  const c=missionReviewCopy(locale,why);
  assert.ok(c.recommendation.every(s=>s.length>8));assert.ok(c.notice.length>10);
 }
});
test('existing mission API and authorization stay intact; changes of scope invalidate stale responses',()=>{
 const page=readFileSync(new URL('../app/detroid/misiones/page.tsx',import.meta.url),'utf8');
 const client=readFileSync(new URL('../app/detroid/misiones/collaboration.tsx',import.meta.url),'utf8');
 const server=readFileSync(new URL('../lib/detroid/enterprise/management-server.ts',import.meta.url),'utf8');
 assert.match(page,/corporateManagementSession\(\)/);
 assert.match(page,/session\.revalidate\(\)/);
 assert.match(page,/cooperativeMissionsEnabled\(\)/);
 assert.match(client,/MissionReviewPanel/);
 assert.match(client,/requestId=useRef\(0\)/);
 assert.match(client,/invalidate\(\);setOrg/);
 assert.match(client,/invalidate\(\);setTeam/);
 assert.match(client,/current===requestId\.current/);
 assert.match(server,/kind==='collaboration'/);
 assert.doesNotMatch(client,/createAdminSupabase|service_role|\.insert\(|\.update\(/);
});
