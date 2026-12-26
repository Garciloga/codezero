import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildProvenanceAtlas} from '../lib/enterprise-provenance-atlas.ts';
import {addOperationalTrace} from '../lib/enterprise-operational-trace.ts';

const memberId='person-1',viewerId='manager-1',at='2026-11-04T07:00:00.000Z';
const base=()=>buildProvenanceAtlas({
  plans:[{id:'plan-1',created_at:'2026-10-03T12:00:00Z',due_at:null,state:'active',goals:[{key:'planning',target:3}]}],
  evidence:[],prisma:null,prismaStatus:'not_shared',asOf:at,
});
const checkin=(id='c-1',changes={})=>({
  id,owner_id:memberId,plan_id:'plan-1',week_number:2,shared_with_manager:true,
  created_at:'2026-11-01T12:00:00Z',...changes,
});
const meeting=(id='m-1',changes={})=>({
  id,employee_id:memberId,manager_id:viewerId,status:'scheduled',
  starts_at:'2026-11-06T13:00:00Z',created_at:'2026-11-01T12:00:00Z',...changes,
});
const project=(id='p-1',changes={})=>({
  id,assigned_to:memberId,assigned_by:viewerId,title:'Proyecto real',state:'in_progress',
  created_at:'2026-10-24T12:00:00Z',...changes,
});
const event=(id=1,changes={})=>({
  id,project_id:'p-1',action:'review',from_state:'draft',to_state:'in_progress',
  occurred_at:'2026-11-02T12:00:00Z',...changes,
});
const transform=(options={})=>addOperationalTrace(base(),{
  memberId,viewerId,asOf:at,
  data:{checkins:[checkin()],meetings:[meeting()],projects:[project()],projectEvents:[event()],...options},
});
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('links ONLY explicit plan/check-in and project/event identifiers; PRISMA remains unrelated',()=>{
  const a=transform();
  const op=a.nodes.filter(n=>n.kind==='operation');
  assert.equal(op.length,4);
  assert.deepEqual(a.links.filter(e=>['plan_checkin','project_event'].includes(e.kind)).map(e=>[e.from,e.to,e.kind]).sort(),[
    ['plan:plan-1','checkin:c-1','plan_checkin'],
    ['project:p-1','project-event:1','project_event'],
  ].sort());
  assert.equal(a.links.filter(e=>e.from.startsWith('prisma:')||e.to.startsWith('prisma:')).length,0);
  assert.ok(!JSON.stringify(a).includes('reflection'));
  assert.ok(!JSON.stringify(a).includes('agreements'));
});

test('never display check-ins that were not explicitly shared, or one-to-ones with another manager',()=>{
  const a=transform({
    checkins:[checkin('shared'),checkin('private',{shared_with_manager:false}),
      checkin('wrong',{owner_id:'other'}),checkin('future',{created_at:'2028-01-01T00:00:00Z'})],
    meetings:[meeting('ok'),meeting('manager-else',{manager_id:'other'}),
      meeting('wrong-person',{employee_id:'other'})],
  });
  assert.deepEqual(a.nodes.filter(n=>n.id.startsWith('checkin:')).map(n=>n.id),['checkin:shared']);
  assert.deepEqual(a.nodes.filter(n=>n.id.startsWith('meeting:')).map(n=>n.id),['meeting:ok']);
});
test('project events cannot leak from other projects or future timestamps, even if provided by a caller',()=>{
  const a=transform({
    projects:[project('p-1'),project('p-2',{assigned_to:'other'}),
      project('p-3',{assigned_by:'other'})],
    projectEvents:[event(1),event(2,{project_id:'p-2'}),event(3,{project_id:'p-3'}),
      event(4,{project_id:'missing'}),event(5,{occurred_at:'2027-03-01T00:00:00Z'})],
  });
  assert.deepEqual(a.nodes.filter(n=>n.id.startsWith('project:')).map(n=>n.id),['project:p-1']);
  assert.deepEqual(a.nodes.filter(n=>n.id.startsWith('project-event:')).map(n=>n.id),['project-event:1']);
  assert.ok(a.links.every(e=>a.nodes.some(n=>n.id===e.from)&&a.nodes.some(n=>n.id===e.to)));
});
test('unavailable independent sources remain unavailable instead of fabricated zero',()=>{
  const a=transform({checkins:null,meetings:null,projects:null,projectEvents:null});
  assert.deepEqual(a.operational,{checkins:'unavailable',meetings:'unavailable',projects:'unavailable',projectEvents:'unavailable'});
  assert.equal(a.nodes.filter(n=>n.kind==='operation').length,0);
});
test('caps, deduplicates and records truncation for unbounded operational histories',()=>{
  const a=transform({
    checkins:Array.from({length:20},(_,i)=>checkin('c-'+i,{week_number:(i%13)+1})),
    meetings:Array.from({length:30},(_,i)=>meeting('m-'+i)),
    projects:Array.from({length:14},(_,i)=>project('p-'+i)),
    projectEvents:Array.from({length:30},(_,i)=>event(i+10,{project_id:'p-0'})),
  });
  assert.equal(a.nodes.filter(n=>n.id.startsWith('checkin:')).length,12);
  assert.equal(a.nodes.filter(n=>n.id.startsWith('meeting:')).length,10);
  assert.equal(a.nodes.filter(n=>n.id.startsWith('project:')).length,8);
  assert.equal(a.nodes.filter(n=>n.id.startsWith('project-event:')).length,18);
  assert.equal(a.truncated.operations,true);
  const ids=new Set(a.nodes.map(n=>n.id));
  assert.ok(a.links.every(l=>ids.has(l.from)&&ids.has(l.to)));
});
test('server uses only authenticated, actor-scoped RLS sources and excludes private notes from selection',()=>{
  const server=read('lib/enterprise-provenance-atlas-server.ts');
  for(const table of ['suite_growth_checkins','suite_one_on_ones','suite_enterprise_projects','suite_enterprise_project_events']){
    assert.ok(server.includes("session.supabase.from('"+table+"')"),table);
  }
  assert.match(server,/\.eq\('owner_id',memberId\)\.eq\('shared_with_manager',true\)/);
  assert.match(server,/\.eq\('employee_id',memberId\)/);
  assert.match(server,/\.eq\('manager_id',session\.user\.id\)/);
  assert.match(server,/\.eq\('assigned_to',memberId\)\.eq\('assigned_by',session\.user\.id\)/);
  assert.match(server,/\.in\('project_id',projects\.map\(project=>project\.id\)\)/);
  assert.doesNotMatch(server,/\.select\([^)]*(?:reflection|blocker|agreements|agenda|evidence_snapshot|review_snapshot|brief)/);
  assert.doesNotMatch(server,/createAdminSupabase|service_role/);
  const ui=read('app/components/enterprise/enterprise-provenance-graph.tsx');
  assert.match(ui,/value:'operation',label:'Operación'/);
  assert.match(ui,/n\.kind==='operation'/);
  assert.match(ui,/plan_checkin/);
  assert.match(ui,/project_event/);
});
