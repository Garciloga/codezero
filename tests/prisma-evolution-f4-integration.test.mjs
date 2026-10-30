import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSeasonService,memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {PRISMA_ARC} from '../lib/prisma-evolution/narrative/arc.ts';
import {replaySeason} from '../lib/prisma-evolution/narrative/season-runtime.ts';
import {projectCausalGraph,graphWindow} from '../lib/prisma-evolution/causal-graph.ts';
import {individualAnalytics,GUARANTEES,MIN_CELL} from '../lib/detroid/prisma-analytics.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

async function playArc(pick,role='team_leader',limit=Infinity){
  const repo=memoryRepository();const svc=createSeasonService(PRISMA_ARC,repo);
  let v=await svc.start({attemptId:'a',actorId:'u',role,experience:'practiced'});let i=0;
  while(!v.finishedArc&&i<limit){const c=v.node.choices.at(pick)??v.node.choices[0];
    v=await svc.decide('a','u',v.revision,{requestId:'r'+(i++),node:v.node.node,choice:c.id,reason:'razonamiento suficiente',confidence:50,assistance:'independent'});}
  return {svc,repo,attempt:await repo.load('a')};
}

test('F1+F2: a consequence planted in one chapter conditions a decision in a later chapter',async()=>{
  const {svc}=await playArc(0);
  const g=await svc.graph('a','u');
  const far=g.edges.filter(e=>e.kind==='carry'&&e.crossChapter);
  assert.ok(far.length>0,'at least one cross-chapter causal edge');
  const byId=new Map(g.nodes.map(n=>[n.id,n]));
  assert.ok(far.some(e=>byId.get(e.to).month-byId.get(e.from).month>=2),'some consequence travels two or more logical months');
});

test('alternative paths produce different causal histories',async()=>{
  const a=projectCausalGraph(replaySeason(PRISMA_ARC,(await playArc(0)).attempt));
  const b=projectCausalGraph(replaySeason(PRISMA_ARC,(await playArc(-1)).attempt));
  const sig=g=>g.edges.filter(e=>e.kind==='carry').map(e=>e.from+'>'+e.to).sort().join(',');
  assert.notEqual(sig(a),sig(b));
});

test('historical reconstruction: replay twice yields an identical graph',async()=>{
  const {attempt}=await playArc(1);
  assert.deepEqual(projectCausalGraph(replaySeason(PRISMA_ARC,attempt)),projectCausalGraph(replaySeason(PRISMA_ARC,structuredClone(attempt))));
});

test('no spoilers: graph exposes only visited decisions and pending counts, never hook summaries or metrics',async()=>{
  const {svc,attempt}=await playArc(0,'employee',4);
  const g=await svc.graph('a','u');
  const visited=attempt.runs.reduce((n,r)=>n+r.commands.length,0);
  assert.equal(g.nodes.length,visited);
  const json=JSON.stringify(g);
  for(const banned of ['summary','delta','metrics','minimumMetrics','later','when','rubric'])assert.ok(!json.includes('"'+banned+'"'),banned);
  for(const p of g.pendingByMonth)assert.deepEqual(Object.keys(p).sort(),['count','month']);
});

test('graph is owner-only',async()=>{
  const {svc}=await playArc(0,'employee',2);
  await assert.rejects(()=>svc.graph('a','intruder'),/ATTEMPT_NOT_FOUND/);
});

test('large graphs: projection and windowing stay fast and bounded',async()=>{
  const {attempt}=await playArc(0);
  const played=replaySeason(PRISMA_ARC,attempt);
  const t=performance.now();
  for(let i=0;i<50;i++)projectCausalGraph(played);
  const g=projectCausalGraph(played);
  // Synthesize a ~4k node graph to exercise the window.
  const big={...g,nodes:Array.from({length:40},(_,k)=>g.nodes.map(n=>({...n,id:n.id+'_'+k,stage:n.stage+k*36}))).flat(),edges:g.edges};
  const w=graphWindow(big,{fromStage:1,toStage:9,limit:200});
  assert.ok(w.nodes.length<=200&&w.nodes.every(n=>n.stage<=9));
  assert.ok(performance.now()-t<2000,'50 projections + window under 2s');
});

test('API exposes the graph only through the guarded season route with strict params',()=>{
  const route=read('app/api/prisma-evolution/season/route.ts');
  assert.match(route,/k!=='id'&&k!=='view'/);
  assert.match(route,/graph!=='graph'/);
  assert.match(route,/prismaSeasonsEnabled\(\)/);
  assert.match(read('app/components/prisma-evolution/season-player.tsx'),/<CausalGraphView/);
});

test('graph UI provides zoom, minimap, month grouping, progressive months, reduced motion and dark mode',()=>{
  const ui=read('app/components/prisma-evolution/causal-graph-view.tsx');
  const css=read('app/components/prisma-evolution/causal-graph-view.module.css');
  for(const s of ['clampTreeZoom','minimap','Cargar meses anteriores','Mes {m.month}','aria-pressed','onKeyDown'])assert.ok(ui.includes(s),s);
  for(const s of ['prefers-reduced-motion','prefers-color-scheme:dark','data-theme="dark"','max-width:640px','min-height:44px'])assert.ok(css.includes(s),s);
});

test('F3 analytics module coexists with F2 seasons (both exported after integration)',()=>{
  assert.equal(typeof individualAnalytics,"function");assert.equal(GUARANTEES.ranksPeople,false);assert.ok(MIN_CELL>=5);
});

test('F2→F3 bridge: owner seasons become simulation attempts and a season summary in personal analytics',async()=>{
  const {svc}=await playArc(0,'employee',12);
  const r=await svc.analytics('u');
  assert.equal(r.basis,'simulation');
  assert.ok(r.attempts.length>=1&&r.attempts.every(a=>a.id.startsWith('a:')&&a.title.startsWith('Temporada · mes ')));
  assert.equal(r.seasons.length,1);
  assert.ok(r.seasons[0].chaptersFinished>=1&&r.seasons[0].currentMonth>=1);
  assert.deepEqual(await svc.analytics('intruder'),{basis:'simulation',attempts:[],seasons:[]});
  const data=individualAnalytics({userId:'00000000-0000-4000-8000-000000000001',organizationId:'00000000-0000-4000-8000-0000000000aa',evidence:[],profile:null,plans:[],catalog:[],narrative:null,attempts:r.attempts,seasons:r.seasons});
  assert.equal(data.seasons.items[0].attemptId,'a');
  assert.ok(data.riskRecovery.decisions>=r.attempts.reduce((n,a)=>n+a.events.length,0));
  assert.equal(data.stateCounts.validated,0,'season play never creates validated competency evidence');
});

test('bridge is personal only: team/organization readers never read seasons',()=>{
  const srv=read('lib/detroid/prisma-analytics-server.ts');
  const team=srv.slice(srv.indexOf('export async function readTeamAnalytics'),srv.indexOf('/** Audited'));
  assert.ok(!team.includes('readSeasons'));
  assert.match(srv,/readSeasons\(\)\]\);/);
  assert.match(read('supabase/migrations/20261031100000_prisma_season_attempts_owner_list.sql'),/to service_role;/);
});
