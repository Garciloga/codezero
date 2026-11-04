import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {personEvidenceTimeline,scopedMeeting,scopedMentoringPairs} from '../lib/enterprise-person-dossier.ts';
const org='00000000-0000-4000-8000-000000000001',person='00000000-0000-4000-8000-000000000002',viewer='00000000-0000-4000-8000-000000000003',outsider='00000000-0000-4000-8000-000000000004';
const time='2026-11-04T10:00:00Z';
const row={id:'a1',organization_id:org,user_id:person,observed_at:'2026-10-21T12:00:00Z',review_source:'manager',kind:'project',critical_errors:[],competency_scores:{planning:3}};
const monthly=rows=>personEvidenceTimeline(rows,org,person,time);
test('24 months without fabricated data; only valid human reviews for this tenant and person',()=>{
 const rows=[row,{...row,id:'a2',kind:'deliverable',observed_at:'2026-11-01T12:00:00Z'},
 {...row,id:'a3',organization_id:outsider},{...row,id:'a4',user_id:outsider},
 {...row,id:'a5',review_source:'self'},{...row,id:'a6',critical_errors:['missing']},
 {...row,id:'a7',observed_at:'2027-01-01T00:00:00Z'},
 {...row,id:'a8',competency_scores:{salary:4}},
 {...row,id:'a9',kind:'unknown'},row];
 const result=monthly(rows);
 assert.equal(result.length,24);
 assert.equal(result[0].month,'2024-12');
 assert.equal(result.at(-1).month,'2026-11');
 assert.equal(result.reduce((n,m)=>n+m.reviews,0),2);
 assert.equal(result.find(x=>x.month==='2026-10').types.project,1);
 assert.equal(result.find(x=>x.month==='2026-11').types.deliverable,1);
 assert.ok(result.some(m=>m.reviews===0));
});
test('review source is never interpreted as workplace performance',()=>{
 assert.equal(monthly([{...row,review_source:'auto'},{...row,id:'human',review_source:'admin'}]).reduce((a,m)=>a+m.reviews,0),1);
 assert.equal(monthly([{...row,competency_scores:{performance:99}}]).reduce((a,m)=>a+m.reviews,0),0);
});
test('1:1 history is shown only to direct participants, not an owner with global team visibility',()=>{
 const a={id:'meet1',organization_id:org,employee_id:person,manager_id:viewer,starts_at:time,status:'proposed',meeting_url:''};
 const b={...a,id:'meet2',manager_id:outsider};
 const c={...a,id:'meet3',employee_id:viewer,manager_id:person};
 assert.deepEqual(scopedMeeting([a,b,c,{...a,id:'meet4',organization_id:outsider}],org,person,viewer).map(m=>m.id),['meet1','meet3']);
 assert.deepEqual(scopedMeeting([a,b],org,person,outsider).map(m=>m.id),['meet2']);
 assert.deepEqual(scopedMeeting([a,b],org,outsider,viewer).map(m=>m.id),[]);
});
test('mentor pair requires mutual accepted and current relationship of both people',()=>{
 const a={id:'pair1',organization_id:org,mentor_id:viewer,mentee_id:person,mentor_accepted_at:time,mentee_accepted_at:time,ended_at:null};
 const list=[a,{...a,id:'pair2',mentee_id:outsider},{...a,id:'pair3',mentor_accepted_at:null},
 {...a,id:'pair4',ended_at:time},{...a,id:'pair5',organization_id:outsider}];
 assert.deepEqual(scopedMentoringPairs(list,org,person,viewer).map(p=>p.id),['pair1']);
 assert.deepEqual(scopedMentoringPairs(list,org,person,outsider).map(p=>p.id),[]);
});
test('server only uses RLS session; old per-person authorization boundary is preserved',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const server=read('lib/enterprise-person-dossier-server.ts');
 const personPage=read('app/teams/[organizationId]/person/[userId]/page.tsx');
 const client=read('app/components/enterprise/enterprise-person-dossier.tsx');
 for(const table of ['learning_evidence_history','learning_development_plans','suite_one_on_ones','mentoring_pairs','suite_mentoring_sessions'])
  assert.ok(server.includes("session.supabase.from('"+table+"')"),table);
 for(const pattern of [/\.eq\('organization_id',org\)/,/\.eq\('user_id',memberId\)/,/\.gte\('observed_at',start\)/,/\.lte\('observed_at',asOf\)/,/scopedMeeting\(/,/scopedMentoringPairs\(/,/parseMeetingUrl\(/,/count:'exact'/])
  assert.match(server,pattern);
 assert.doesNotMatch(server,/createAdminSupabase|service_role|workspace_directory|Math.random/);
 assert.match(personPage,/if\(!permitted\)redirect\('\/dashboard'\)/);
 assert.ok(personPage.indexOf('if(!permitted)redirect')<personPage.indexOf('loadEnterprisePersonDossier('));
 assert.match(client,/EXPEDIENTE 360/);
 assert.match(client,/aria-pressed/);
 assert.match(client,/No se pudo consultar el historial/);
 assert.match(client,/solo aparecen en el Atlas tras validar/);
});
