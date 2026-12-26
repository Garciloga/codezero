import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildProvenanceAtlas} from '../lib/enterprise-provenance-atlas.ts';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const now='2026-11-04T05:00:00.000Z';
const plan=(id,goals=[{key:'communication',target:3}],extra={})=>({
  id,created_at:'2026-09-01T09:00:00.000Z',due_at:'2027-01-01T00:00:00Z',
  state:'active',goals,...extra,
});
const evidence=(id,extra={})=>({
  id,observed_at:'2026-10-01T10:00:00.000Z',review_source:'manager',
  kind:'project',critical_errors:[],competency_scores:{communication:3},...extra,
});
const snapshot={
  source:'authorized_individual_season_map_v1',memberLabel:'Ejemplo',decisions:2,
  months:['M01','M02'],
  realNodes:[
    {id:'r1',sequence:1,month:'M01',title:'Primer caso',choice:'Validar antecedentes',observedCauseSequences:[]},
    {id:'r2',sequence:2,month:'M02',title:'Segundo caso',choice:'Corregir el plan',observedCauseSequences:[1]},
  ],
  realEdges:[
    {from:'r1',to:'r2',kind:'chronological'},
    {from:'r1',to:'r2',kind:'observed_cause'},
  ],
  silhouettes:[],
};
const build=(opts={})=>buildProvenanceAtlas({
  plans:[plan('plan1')],evidence:[evidence('e1')],
  prisma:null,prismaStatus:'not_shared',asOf:now,...opts,
});

test('only explicit plan goals and human reviewed evidence connect through known competency keys',()=>{
  const result=build();
  assert.deepEqual(result.nodes.map(x=>x.kind).sort(),['plan','review','skill']);
  assert.deepEqual(result.links.map(x=>x.kind).sort(),['declared_goal','reviewed_competency']);
  assert.ok(result.links.some(x=>x.from==='plan:plan1'&&x.to==='skill:communication'));
  assert.ok(result.links.some(x=>x.from==='evidence:e1'&&x.to==='skill:communication'));
  assert.ok(result.nodes.every(x=>!x.title.includes('aptitud')||x.kind==='skill'));
});

test('no skill link or node for unrecognized goals; no unread or flawed/auto/self evidence',()=>{
  const result=build({
    plans:[plan('p1',[{key:'hiring',target:4},{key:'planning',target:3}])],
    evidence:[
      evidence('good',{competency_scores:{planning:2}}),
      evidence('self',{review_source:'self'}),
      evidence('auto',{review_source:'auto'}),
      evidence('fault',{critical_errors:['invalid']}),
      evidence('missing',{critical_errors:null}),
      evidence('future',{observed_at:'2030-01-02T00:00:00Z'}),
      evidence('unknown',{competency_scores:{promotion:4}}),
    ],
  });
  assert.equal(result.nodes.filter(n=>n.kind==='review').length,1);
  assert.equal(result.nodes.filter(n=>n.kind==='skill').length,1);
  assert.ok(!JSON.stringify(result).includes('skill:hiring'));
  assert.equal(result.links.length,2);
});

test('only explicitly consented PRISMA replay edges are preserved, isolated from evidence',()=>{
  const result=build({prisma:snapshot,prismaStatus:'available'});
  assert.equal(result.nodes.filter(n=>n.kind==='prisma').length,2);
  assert.ok(result.links.some(e=>e.kind==='prisma_carry'));
  assert.ok(result.links.some(e=>e.kind==='prisma_chronology'));
  assert.ok(!result.links.some(e=>
    e.kind.startsWith('prisma_')&&(!e.from.startsWith('prisma:')||!e.to.startsWith('prisma:'))));
  assert.ok(result.nodes.filter(n=>n.kind==='prisma').every(n=>n.date===null));
});

test('never serialize unshared or simulated scenarios as real decisions',()=>{
  const unshared=build({prisma:snapshot,prismaStatus:'not_shared'});
  assert.equal(unshared.nodes.filter(n=>n.kind==='prisma').length,0);
  const synthetic=build({prisma:{...snapshot,source:'synthetic_preview_v1'},prismaStatus:'available'});
  assert.equal(synthetic.nodes.filter(n=>n.kind==='prisma').length,0);
  const unavailable=build({plans:null,evidence:null,prisma:null,prismaStatus:'disabled'});
  assert.equal(unavailable.sources.plans,'unavailable');
  assert.equal(unavailable.sources.evidence,'unavailable');
  assert.equal(unavailable.nodes.length,0);
});

test('bound node sizes and do not create orphan edges from truncated PRISMA replay',()=>{
  const many=Array.from({length:40},(_,i)=>({
    id:'r'+(i+1),sequence:i+1,month:'M'+(1+Math.floor(i/4)),
    title:'Capítulo '+i,choice:'Resolver '+i,observedCauseSequences:[],
  }));
  const result=build({
    plans:Array.from({length:16},(_,i)=>plan('p'+i,[{key:'communication',target:3}])),
    evidence:Array.from({length:33},(_,i)=>evidence('e'+i)),
    prisma:{...snapshot,realNodes:many,
      realEdges:many.slice(1).map((n,i)=>({from:'r'+(i+1),to:n.id,kind:'chosen'}))},
    prismaStatus:'available',
  });
  assert.equal(result.nodes.filter(n=>n.kind==='plan').length,10);
  assert.equal(result.nodes.filter(n=>n.kind==='review').length,18);
  assert.equal(result.nodes.filter(n=>n.kind==='prisma').length,22);
  assert.ok(result.truncated.plans&&result.truncated.evidence&&result.truncated.prisma);
  const ids=new Set(result.nodes.map(n=>n.id));
  assert.ok(result.links.every(e=>ids.has(e.from)&&ids.has(e.to)));
});
test('route and server reader enforce selected employee, RLS and consent twice',()=>{
  const server=read('lib/enterprise-provenance-atlas-server.ts');
  const page=read('app/teams/[organizationId]/suite-360/atlas/page.tsx');
  const suite=read('app/components/enterprise/enterprise-suite-360.tsx');
  const graph=read('app/components/enterprise/enterprise-provenance-graph.tsx');
  assert.match(page,/requireOrganization\(org,LEADERS\)/);
  assert.match(page,/isUuid\(integrante\)/);
  assert.match(page,/command\.people\.some\(p=>p\.id===integrante&&Boolean\(p\.href\)\)/);
  assert.match(server,/command\.organizationId!==session\.organization\.id/);
  assert.match(server,/session\.supabase\.from\('learning_evidence_history'\)/);
  assert.match(server,/session\.supabase\.from\('learning_development_plans'\)/);
  assert.match(server,/\.eq\('organization_id',command\.organizationId\)\.eq\('user_id',memberId\)/);
  assert.match(server,/sharedSeasonList\(command\.organizationId,memberId\)/);
  assert.match(server,/readSharedSeasonMap\(command\.organizationId,memberId,attemptId\)/);
  assert.match(server,/attempts\.some\(item=>item\.id===attemptId\)/);
  assert.doesNotMatch(server,/createAdminSupabase|service_role/);
  assert.match(suite,/suite-360\/atlas/);
  assert.match(graph,/Relaciones verificables, no consecuencias inventadas/);
  assert.match(graph,/Sin intento seleccionado/);
  assert.match(graph,/aria-pressed/);
});
