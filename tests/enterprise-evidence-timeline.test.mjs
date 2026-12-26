import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  timelineMonths,buildEvidenceTimeline,unavailableEvidenceTimeline,
} from '../lib/enterprise-evidence-timeline.ts';

const five=Array.from({length:5},(_,i)=>({
  id:'employee-'+i,href:'/teams/ORG/person/employee-'+i,teamIds:['north',...(i<2?['small']:[])],
}));
const evidence=(id,user='employee-0',when='2026-11-03T10:00:00.000Z',extra={})=>({
  id,user_id:user,observed_at:when,review_source:'manager',
  critical_errors:[],kind:'project',competency_scores:{communication:3,planning:2},...extra,
});
const asOf='2026-11-04T12:00:00.000Z';

test('exactly 24 chronological months, including year transitions and no future months',()=>{
  const months=timelineMonths('2026-11');
  assert.equal(months.length,24);
  assert.equal(months[0],'2024-12');
  assert.equal(months[23],'2026-11');
  assert.equal(new Set(months).size,24);
  assert.throws(()=>timelineMonths('2026-13'),/INVALID_TIMELINE/);
  assert.throws(()=>timelineMonths('2026-11',25),/INVALID_TIMELINE/);
});
test('aggregate approved evidence and reviewed participants without leaking identities',()=>{
  const rows=[
    evidence('a'),evidence('b','employee-1','2026-11-03T11:00:00Z',{kind:'exercise',competency_scores:{data:3}}),
    evidence('c','employee-2','2026-10-12T11:00:00Z',{kind:'capstone'}),
    evidence('c','employee-2','2026-10-12T11:00:00Z',{kind:'capstone'}),
    evidence('older','employee-4','2024-12-20T11:00:00Z',{kind:'deliverable'}),
  ];
  const result=buildEvidenceTimeline(rows,five,'2026-11',asOf);
  assert.equal(result.status,'ready');
  const now=result.buckets.all.at(-1);
  assert.deepEqual({reviewed:now.reviews,people:now.participants,skills:now.competencies},{reviewed:2,people:2,skills:3});
  assert.deepEqual(now.types,{exercise:1,deliverable:0,project:1,capstone:0});
  assert.equal(result.buckets.all.at(-2).reviews,1);
  assert.equal(result.buckets.all[0].reviews,1);
  assert.equal(result.buckets.north.at(-1).reviews,2);
  assert.equal(result.buckets.small,undefined);
  assert.ok(!JSON.stringify(result).includes('employee-'));
});
test('exclude self-reports, missing evidence, critical errors, future submissions, unauthorized people and unreviewed kinds',()=>{
  const rows=[
    evidence('good'),evidence('unknown','outsider'),evidence('private','employee-private'),
    evidence('self','employee-1','2026-11-03T10:00:00Z',{review_source:'self'}),
    evidence('auto','employee-1','2026-11-03T10:00:00Z',{review_source:'auto'}),
    evidence('critical','employee-1','2026-11-03T10:00:00Z',{critical_errors:['invalid']}),
    evidence('pending','employee-1','2026-11-03T10:00:00Z',{critical_errors:null}),
    evidence('after','employee-1','2026-11-05T10:00:00Z'),
    evidence('old','employee-1','2024-11-20T10:00:00Z'),
    evidence('badscore','employee-1','2026-11-03T10:00:00Z',{competency_scores:{communication:10}}),
    evidence('unknownkind','employee-1','2026-11-03T10:00:00Z',{kind:'promotion'}),
  ];
  const participants=[...five,{id:'employee-private',href:null,teamIds:['north']}];
  const result=buildEvidenceTimeline(rows,participants,'2026-11',asOf);
  assert.equal(result.buckets.all.at(-1).reviews,1);
  assert.equal(result.buckets.all.at(-1).participants,1);
  assert.equal(result.buckets.all.reduce((sum,x)=>sum+x.reviews,0),1);
});
test('aggregate reports refuse tiny cohorts; no evidence is zero only for a query completed successfully',()=>{
  const empty=buildEvidenceTimeline([],five,'2026-11',asOf);
  assert.equal(empty.buckets.all.length,24);
  assert.ok(empty.buckets.all.every(x=>x.reviews===0));
  const tiny=buildEvidenceTimeline([evidence('a')],five.slice(0,4),'2026-11',asOf);
  assert.equal(tiny.buckets.all,undefined);
  const unavailable=unavailableEvidenceTimeline('2026-11',asOf);
  assert.equal(unavailable.status,'unavailable');
  assert.deepEqual(unavailable.buckets,{});
});
test('server history reader is session-RLS, tenant-specific, paginated and fails closed',()=>{
  const src=readFileSync(new URL('../lib/enterprise-evidence-timeline-server.ts',import.meta.url),'utf8');
  const page=readFileSync(new URL('../app/teams/[organizationId]/suite-360/page.tsx',import.meta.url),'utf8');
  const view=readFileSync(new URL('../app/components/enterprise/enterprise-suite-360.tsx',import.meta.url),'utf8');
  assert.match(src,/session\.supabase\.from\('learning_evidence_history'\)/);
  assert.match(src,/\.eq\('organization_id',command\.organizationId\)/);
  assert.match(src,/\.in\('user_id',ids\)/);
  assert.match(src,/\.gte\('observed_at',start\)/);
  assert.match(src,/\.lt\('observed_at',end\)/);
  assert.match(src,/readWorkspacePages/);
  assert.doesNotMatch(src,/createAdminSupabase|service_role|serviceRole/);
  assert.match(page,/loadEnterpriseEvidenceTimeline\(session,command,currentMonth,asOf\)/);
  assert.match(view,/evidenceTimeline\.buckets\[team\|\|'all'\]/);
  assert.match(view,/TRAZABILIDAD · 24 MESES/);
});
