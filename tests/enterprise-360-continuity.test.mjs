import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildProvenanceAtlas} from '../lib/enterprise-provenance-atlas.ts';
import {addOperationalTrace} from '../lib/enterprise-operational-trace.ts';
import {extendEnterpriseContinuity} from '../lib/enterprise-360-continuity.ts';

const asOf='2026-11-04T07:00:00.000Z';
const member='person-1',viewer='mentor-1';
const plan={id:'plan-1',created_at:'2026-10-01T12:00:00Z',due_at:null,state:'active',goals:[{key:'planning',target:3}]};
const base=()=>addOperationalTrace(buildProvenanceAtlas({
  plans:[plan],evidence:[],prisma:null,prismaStatus:'not_shared',asOf,
}),{
  data:{
    checkins:[],meetings:[],
    projects:[{id:'project-1',assigned_to:member,assigned_by:viewer,title:'Proyecto de prueba',state:'in_progress',created_at:'2026-10-15T10:00:00Z'}],
    projectEvents:[
      {id:1,project_id:'project-1',action:'review',from_state:'submitted',to_state:'approved',occurred_at:'2026-11-02T12:00:00Z'},
      {id:2,project_id:'project-1',action:'submit',from_state:'draft',to_state:'submitted',occurred_at:'2026-10-31T12:00:00Z'},
    ],
  },memberId:member,viewerId:viewer,asOf,
});
const pair=(id='pair-1',extra={})=>({
  id,mentor_id:viewer,mentee_id:member,mentor_accepted_at:'2026-10-01T12:00:00Z',
  mentee_accepted_at:'2026-10-02T12:00:00Z',ended_at:null,created_at:'2026-09-29T12:00:00Z',...extra,
});
const session=(id='s-1',extra={})=>({
  id,pair_id:'pair-1',state:'scheduled',created_at:'2026-10-03T12:00:00Z',
  scheduled_at:'2026-11-08T12:00:00Z',...extra,
});
const campaign=(id='campaign-1',extra={})=>({
  id,created_by:viewer,recipient_ids:[member],title:'Taller de formación',
  state:'sent',created_at:'2026-10-04T12:00:00Z',dispatched_at:'2026-10-05T12:00:00Z',...extra,
});
const result=(extra={})=>({
  campaign_id:'campaign-1',recipient_id:member,decision:'queued',
  processed_at:'2026-10-05T12:00:00Z',email_queued:true,...extra,
});
const full=(opts={})=>extendEnterpriseContinuity(base(),{
  memberId:member,viewerId:viewer,asOf,campaignAccess:true,
  data:{pairs:[pair()],sessions:[session()],campaigns:[campaign()],campaignResults:[result()],...opts},
});
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('only mutually accepted, active mentoring pair and consented session are linked by pair_id',()=>{
 const d=full();
 assert.ok(d.nodes.some(n=>n.id==='mentor-pair:pair-1'));
 assert.ok(d.nodes.some(n=>n.id==='mentor-session:s-1'));
 assert.ok(d.links.some(x=>x.kind==='mentoring_session'&&x.from==='mentor-pair:pair-1'&&x.to==='mentor-session:s-1'));
 assert.ok(!JSON.stringify(d).includes('agenda'));
 assert.ok(!JSON.stringify(d).includes('summary'));
});

test('reject mentorship not yet accepted, ended, other mentor, foreign mentee, future, or unrelated session',()=>{
 const d=full({
  pairs:[
    pair(),pair('a',{mentor_accepted_at:null}),pair('b',{mentee_accepted_at:null}),
    pair('c',{ended_at:'2026-11-02T12:00:00Z'}),pair('d',{mentor_id:'stranger'}),
    pair('e',{mentee_id:'stranger'}),pair('f',{created_at:'2027-01-01T12:00:00Z'}),
  ],
  sessions:[session(),session('foreign',{pair_id:'c'}),session('future',{created_at:'2027-01-01T00:00:00Z'})],
 });
 assert.deepEqual(d.nodes.filter(n=>n.source==='mentoring_pairs').map(n=>n.id),['mentor-pair:pair-1']);
 assert.deepEqual(d.nodes.filter(n=>n.source==='suite_mentoring_sessions').map(n=>n.id),['mentor-session:s-1']);
});

test('campaigns require exact creator and recipient; results identify processing, not course completion',()=>{
 const d=full({
  campaigns:[campaign(),campaign('not-mine',{created_by:'someone-else'}),
    campaign('not-recipient',{recipient_ids:['other']}),
    campaign('future',{created_at:'2029-01-01T12:00:00Z'})],
  campaignResults:[result(),result({campaign_id:'not-mine'}),result({recipient_id:'other'}),
    result({processed_at:'2030-01-01T12:00:00Z'})],
 });
 assert.deepEqual(d.nodes.filter(n=>n.source==='suite_training_campaigns').map(n=>n.id),['campaign:campaign-1']);
 assert.deepEqual(d.nodes.filter(n=>n.source==='suite_training_campaign_results').map(n=>n.id),['campaign-result:campaign-1:person-1']);
 assert.ok(d.links.some(l=>l.kind==='campaign_delivery'&&l.from==='campaign:campaign-1'));
 assert.ok(d.nodes.find(n=>n.id.startsWith('campaign-result:')).detail.includes('no entregado'));
 assert.ok(!JSON.stringify(d).includes('certificación obtenida'));
});

test('project outcomes are audited workflow states only, never financial or individual performance assertions',()=>{
 const d=full();
 assert.equal(d.verifiedOutcomes,1);
 const n=d.nodes.find(x=>x.id==='project-event:1');
 assert.equal(n.kind,'outcome');
 assert.match(n.detail,/no es un indicador económico ni una evaluación laboral/);
 assert.equal(d.nodes.find(x=>x.id==='project-event:2').kind,'operation');
 assert.ok(d.links.some(x=>x.from==='project:project-1'&&x.to==='project-event:1'));
 assert.equal(d.links.some(x=>x.from.startsWith('prisma:')&&x.to.startsWith('project:')),false);
});

test('Nara suggestions are deterministic, source anchored, privacy-aware and cannot update anything',()=>{
 const d=full({sessions:[],campaignResults:[]});
 assert.ok(d.naraHints.some(h=>h.id==='checkin-visibility'));
 assert.ok(d.naraHints.some(h=>h.id==='mentoring-session'));
 assert.ok(d.naraHints.some(h=>h.id==='campaign-status'));
 assert.ok(d.naraHints.some(h=>h.id==='project-process'));
 const ids=new Set(d.nodes.map(n=>n.id));
 assert.ok(d.naraHints.every(h=>ids.has(h.nodeId)));
 assert.ok(d.naraHints.every(h=>!/(despedir|contratar|promover automáticamente|idoneidad)/i.test(h.title+' '+h.detail)));
 const noInfo=full({pairs:null,sessions:null,campaigns:null,campaignResults:null});
 assert.equal(noInfo.continuity.mentoring,'unavailable');
 assert.equal(noInfo.continuity.campaignResults,'unavailable');
 assert.equal(noInfo.naraHints.some(h=>h.id==='mentoring-session'||h.id==='campaign-status'),false);
});

test('truncation and campaign access denial cannot reveal unauthorized recipients',()=>{
 const d=full({campaigns:[campaign(),campaign('extra')],campaignResults:[result()]});
 assert.equal(d.continuity.campaigns,'ready');
 const restricted=extendEnterpriseContinuity(base(),{memberId:member,viewerId:viewer,asOf,campaignAccess:false,
  data:{pairs:[],sessions:[],campaigns:[campaign()],campaignResults:[result()]}});
 assert.equal(restricted.continuity.campaigns,'restricted');
 assert.equal(restricted.nodes.some(n=>n.source==='suite_training_campaigns'),false);
 assert.equal(restricted.naraHints.some(h=>h.id==='campaign-status'),false);
});

test('server reads use JWT/RLS with explicit person, consent, campaign creator/recipient and no narrative notes',()=>{
 const s=read('lib/enterprise-provenance-atlas-server.ts');
 for(const table of ['mentoring_pairs','suite_mentoring_sessions','suite_training_campaigns','suite_training_campaign_results']){
  assert.ok(s.includes("session.supabase.from('"+table+"')"),table);
 }
 assert.match(s,/\.eq\('mentor_id',session\.user\.id\)/);
 assert.match(s,/\.eq\('mentee_id',memberId\)/);
 assert.match(s,/\.not\('mentor_accepted_at','is',null\)/);
 assert.match(s,/\.not\('mentee_accepted_at','is',null\)/);
 assert.match(s,/\.eq\('created_by',session\.user\.id\)/);
 assert.match(s,/\.contains\('recipient_ids',\[memberId\]\)/);
 assert.match(s,/\.eq\('recipient_id',memberId\)/);
 assert.doesNotMatch(s,/createAdminSupabase|service_role|select\([^)]*(?:summary|agenda|reflection|review_note|evidence_snapshot)/);
});

test('UI exposes five operational sources, audited outcomes, and explicit evidence anchored Nara hints',()=>{
 const u=read('app/components/enterprise/enterprise-provenance-graph.tsx');
 assert.match(u,/NARA · CONTEXTO VERIFICABLE/);
 assert.match(u,/atlas\.naraHints/);
 assert.match(u,/atlas\.continuity\.mentoring/);
 assert.match(u,/atlas\.continuity\.campaignResults/);
 assert.match(u,/kind:'outcome'/);
 assert.match(u,/mentoring_session:'Sesión vinculada/);
 assert.match(u,/campaign_delivery:'Procesamiento vinculado/);
 assert.match(u,/resultados de proceso|Resultados de proceso/i);
 assert.match(u,/No son puntuaciones, predicciones ni decisiones automáticas/);
});
