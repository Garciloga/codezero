import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {positionArc,POSITION_TREE_MIN_AGGREGATE} from '../lib/prisma-evolution/position-trees.ts';
import {createPositionService,replayPosition,positionAttemptId} from '../lib/prisma-evolution/position-history.ts';
import {positionTreeView,reachedMonth} from '../lib/prisma-evolution/position-view.ts';
import {teamPositionView,organizationPositionAnalytics} from '../lib/prisma-evolution/position-team.ts';

const approved=p=>positionArc(p).map(ch=>({...ch,status:'approved'}));
const ORG='00000000-0000-4000-8000-0000000000aa', OTHER='00000000-0000-4000-8000-0000000000bb';
const SECRET='MI RAZONAMIENTO PRIVADO 12345';
async function play(position,{stages=6,shortcut=false,nonce='abc123',user='u1'}={}){
  const repo=memoryRepository(),id=positionAttemptId(position,nonce),svc=createPositionService(position,repo,approved(position));
  let v=await svc.start({attemptId:id,actorId:user,role:'employee',experience:'practiced'}),seq=0;
  while(!v.finishedArc&&seq<90&&v.chapter.order<=stages){
    const c=(shortcut&&v.node.choices.find(c=>c.id==='accelerate'))||v.node.choices[0];
    v=await svc.decide(id,user,v.revision,{requestId:'r'+seq++,node:v.node.node,choice:c.id,reason:SECRET,confidence:40,assistance:'guided'});
    if(v.chapter.order>stages)break;
  }
  return repo.load(id);
}
const view=(p,a,m=12)=>positionTreeView(p,replayPosition(p,a,approved(p)),m);

test('individual view: locked stages carry no content (spoiler protection)',async()=>{
  const a=await play('customer_success',{stages:2});
  const v=view('customer_success',a);
  assert.deepEqual(v.stages.map(s=>s.status),['completed','completed','current','locked','locked','locked']);
  const future=positionArc('customer_success').slice(3);
  const locked=JSON.stringify(v.stages.filter(s=>s.status==='locked'));
  for(const ch of future){assert.ok(!locked.includes(ch.title['es-MX']));for(const n of ch.nodes)assert.ok(!locked.includes(n.title['es-MX']));}
  assert.ok(v.stages.filter(s=>s.status==='locked').every(s=>Object.keys(s).sort().join()==='level,order,status'));
  assert.ok(!JSON.stringify(v).includes(SECRET),'reasons are not projected');
});

test('individual view: month is capped to the reached month (no deferred spoilers)',async()=>{
  const a=await play('account_manager',{stages:1,shortcut:true});
  const played=replayPosition('account_manager',a,approved('account_manager'));
  assert.equal(reachedMonth(played),2);
  const v=positionTreeView('account_manager',played,12);
  assert.equal(v.month,2);
  assert.equal(v.longShadow.planted,true);
  assert.equal(v.longShadow.echoes.length,0,'month 3+ echoes stay hidden at month 2');
  assert.throws(()=>positionTreeView('account_manager',played,13),/INVALID_MONTH/);
});

test('individual view: complete path, consistent percentages and simulation disclaimers',async()=>{
  const a=await play('developer',{shortcut:true});
  const v=view('developer',a);
  assert.equal(v.progress.completionPercent,100);
  assert.equal(v.progress.levelsExperienced.length,6);
  assert.ok(v.practiceAreas.length>0,'shortcuts suggest practice');
  assert.equal(v.notJobPerformance,true);assert.equal(v.notCompetencyEvidence,true);
});

async function rows(position,n,{org=ORG,team='t1',month='2026-10'}={}){
  const out=[];
  for(let i=0;i<n;i++){
    const a=await play(position,{nonce:'n'+String(i).padStart(5,'0'),user:'user'+i,shortcut:i%2===0});
    const stripped={...a,runs:a.runs.map(r=>({...r,commands:r.commands.map(({reason,...c})=>c)}))};
    out.push({organizationId:org,userId:position+i,displayName:'Persona '+String.fromCharCode(90-i),teamIds:[team],attempt:stripped,updatedAt:month+'-15T00:00:00Z'});
  }
  return out;
}

test('team leader: shared progress per person, no reasons/choices, alphabetical (no ranking)',async()=>{
  const r=await rows('pre_sales',3);
  const t=teamPositionView(ORG,r,approved);
  assert.equal(t.members.length,3);
  const names=t.members.map(m=>m.displayName);assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b,'es')));
  const json=JSON.stringify(t);
  for(const f of [SECRET,'accelerate','requestId','"choice"','"reason"'])assert.ok(!json.includes(f),f);
  assert.ok(t.members.every(m=>m.positions[0].completionPercent===100));
  assert.equal(t.comparisonIsNotRanking,true);
});

test('admin: suppression below threshold, coverage consistent, groupings by position/team/period',async()=>{
  const big=await rows('onboarding',POSITION_TREE_MIN_AGGREGATE), small=await rows('sdr_bdr',2,{team:'t2',month:'2026-09'});
  const all=[...big,...small];
  const byPos=organizationPositionAnalytics(ORG,all,'position',[],approved);
  assert.deepEqual(byPos.groups.map(g=>g.key),['onboarding']);
  assert.equal(byPos.suppressedGroups,1);
  const g=byPos.groups[0];
  assert.equal(g.coveragePercent,Math.round(g.stagesCompleted/g.possibleStages*100));
  assert.equal(g.coveragePercent,100);
  const byTeam=organizationPositionAnalytics(ORG,all,'team',[{id:'t1',name:'Ventas'}],approved);
  assert.deepEqual(byTeam.groups.map(g=>g.label),['Ventas']);
  const byPeriod=organizationPositionAnalytics(ORG,all,'period',[],approved);
  assert.deepEqual(byPeriod.groups.map(g=>g.key),['2026-10']);
  assert.ok(!JSON.stringify(byPos).includes('Persona'),'no individual names in admin aggregates');
});

test('multi-company isolation: rows from another organization are rejected',async()=>{
  const r=[...await rows('onboarding',5),...await rows('onboarding',1,{org:OTHER})];
  assert.throws(()=>teamPositionView(ORG,r,approved),/INVALID_ANALYTICS_SCOPE/);
  assert.throws(()=>organizationPositionAnalytics(ORG,r,'position',[],approved),/INVALID_ANALYTICS_SCOPE/);
});

test('tampered or cross-position attempts are dropped, not counted',async()=>{
  const r=await rows('onboarding',5);
  r[0]={...r[0],attempt:{...r[0].attempt,attemptId:'pt-developer-zzzzzz'}};
  r[1]={...r[1],attempt:{...r[1].attempt,runs:[{...r[1].attempt.runs[0],commands:[{...r[1].attempt.runs[0].commands[0],choice:'invented'}]}]}};
  const a=organizationPositionAnalytics(ORG,r,'position',[],approved);
  assert.equal(a.groups.length,0,'3 valid onboarding people < threshold');
});

const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
test('UI contract: accessible, responsive, Prisma tokens, disclaimer, no future content',()=>{
  const tsx=src('app/components/prisma-evolution/position-tree-panel.tsx'),css=src('app/components/prisma-evolution/position-tree-panel.module.css');
  assert.match(tsx,/role="progressbar"/);assert.match(tsx,/aria-valuenow/);assert.match(tsx,/aria-labelledby/);
  assert.match(tsx,/No son una evaluación de desempeño laboral/);
  assert.match(tsx,/'title' in stage/,'locked stages render no title');
  assert.match(css,/var\(--user-surface/);assert.match(css,/backdrop-filter/);
  assert.match(css,/overflow-wrap:anywhere/);assert.match(css,/min-width:0/);assert.match(css,/minmax\(min\(100%/);
  assert.match(css,/@media\(max-width:640px\)/);assert.match(css,/prefers-reduced-motion/);
  assert.ok(!/(?<![-\w])width:\s*\d{3,}px/.test(css),'no fixed wide widths');
});

test('API and server contract: flag-gated, release-gated, strict params, no enumeration',()=>{
  const server=src('lib/prisma-evolution/position-server.ts'),api=src('app/api/prisma-evolution/position/route.ts'),an=src('app/api/prisma-evolution/position/analytics/route.ts');
  assert.match(server,/CODEZERO_PRISMA_POSITION_TREES === '1'/);
  assert.match(server,/PLAYABLE\.includes/);assert.match(server,/prisma_position_progress_scope/);
  assert.match(server,/import 'server-only'/);
  assert.match(api,/write\.action==='explore'/);assert.match(api,/comparisonAuthorized:false/);
  assert.match(an,/status===403\?404/);
  assert.match(api,/consumeRateLimit/);
  assert.match(server,/consumeRateLimit\('prisma-position-analytics:' \+ s\.user\.id/,'rate limit keyed by authenticated viewer');
  assert.ok(!/consumeRateLimit/.test(an),'no pre-auth org-keyed limit');
});

test('migration contract: additive, authorized via existing scope, shared-only, reasons stripped',()=>{
  const sql=src('supabase/migrations/20261104130000_prisma_position_progress_scope.sql');
  assert.match(sql,/public\.prisma_analytics_scope\(p_actor, p_org, p_level\)/);
  assert.match(sql,/revoked_at is null/);assert.match(sql,/c - 'reason'/);assert.match(sql,/like 'pt-%'/);
  assert.match(sql,/revoke all on function public\.prisma_position_progress_scope\(uuid,uuid,text\) from public, anon, authenticated/);
  assert.ok(!/\b(alter|drop|delete|update|truncate)\b/i.test(sql.replace(/--.*$/gm,'')),'additive only');
  assert.ok(src('supabase/rollbacks/20261104130000_prisma_position_progress_scope.down.sql').includes('drop function'));
});
