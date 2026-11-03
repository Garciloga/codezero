import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScenario} from '../lib/detroid/engine.ts';
import {compileChapter,EMPTY_WORLD} from '../lib/prisma-evolution/narrative/compiler.ts';
import {createSeasonService,memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {replaySeason} from '../lib/prisma-evolution/narrative/season-runtime.ts';
import {AM_MONTH_01,AM_HOOKS} from '../lib/prisma-evolution/longitudinal/account-manager-m01.ts';
import {consequenceLedger} from '../lib/prisma-evolution/position-history.ts';
import {positionArc} from '../lib/prisma-evolution/position-trees.ts';
import {editorialCoverage,positionCatalog,EDITORIAL_TARGET} from '../lib/prisma-evolution/position-catalog.ts';

const arc=AM_MONTH_01.map(c=>({...c,status:'approved'}));
async function play(order){
  const repo=memoryRepository(),svc=createSeasonService(arc,repo);
  let v=await svc.start({attemptId:'am',actorId:'u',role:'employee',experience:'practiced'}),seq=0;
  const seen=[];
  while(!v.finishedArc&&seq<40){
    const c=order.map(id=>v.node.choices.find(c=>c.id===id)).find(Boolean)??v.node.choices[0];
    seen.push(v.node.node+':'+c.id);
    v=await svc.decide('am','u',v.revision,{requestId:'r'+seq++,node:v.node.node,choice:c.id,reason:'Reviso margen y compromisos.',confidence:50,assistance:'independent'});
  }
  assert.ok(v.finishedArc,'month 1 can be finished');
  return {seen,played:replaySeason(arc,await repo.load('am'))};
}

test('pilot chapters compile and validate for every role and experience band',()=>{
  const worlds=[EMPTY_WORLD,{...EMPTY_WORLD,flags:['am_discount_hidden','am_discount_unverified'],relations:{hector:-2}}];
  for(const ch of AM_MONTH_01)for(const role of ['employee','team_leader','admin'])for(const experience of ['new','practiced','senior'])
    for(const world of worlds)validateScenario(compileChapter(ch,{role,experience,world}).scenario);
  assert.ok(AM_MONTH_01.every(c=>c.status==='draft'),'never auto-enabled');
});

test('pilot is hand-authored: no template phrasing, named cast present, distinct node texts',()=>{
  const text=JSON.stringify(AM_MONTH_01);
  for(const t of ['La revisión revela','Etapa ','Antes del cierre, otra prioridad'])assert.ok(!text.includes(t),t);
  for(const n of ['Elena Prado','Héctor','Rita','Metalúrgica Norte'])assert.ok(text.includes(n),n);
  const titles=AM_MONTH_01.flatMap(c=>c.nodes.map(n=>n.title['es-MX']));
  assert.equal(new Set(titles).size,titles.length);
  const template=new Set(positionArc('account_manager').flatMap(c=>c.nodes.map(n=>n.title['es-MX'])));
  assert.ok(titles.every(t=>!template.has(t)));
});

test('unverified discount plants months 3/6/9/12 and constrains a later choice in the same month',async()=>{
  const {seen,played}=await play(['grant-now','deflect','confirm-real','minimize','check-service','buy-capacity','absorb']);
  const world=played.at(-1).worldAfter;
  for(const h of Object.values(AM_HOOKS))assert.ok(world.hooks.some(x=>x.id===h.id),h.id);
  assert.ok(seen.includes('budget-clash:absorb'),'week-1 decision blocks external capacity in chapter 3');
  const l=consequenceLedger(played,3);
  assert.ok(l.entries.some(e=>e.kind==='deferred'&&e.detail==='am-m3-renewal-base'&&e.chapter==='am-y-m01-c1'&&e.choice==='grant-now'),'traced to its cause');
  assert.ok(!l.entries.some(e=>e.month>3),'no spoilers');
});

test('a hidden historical error can be recovered later in the month',async()=>{
  const {seen,played}=await play(['grant-now','deflect','confirm-real','own-it','renegotiate-scope']);
  assert.ok(seen.includes('hidden-surface:own-it')&&seen.includes('recovery:renegotiate-scope'));
  const w=played.at(-1).worldAfter;
  assert.ok(!w.flags.includes('am_discount_hidden'));assert.ok(w.flags.includes('am_discount_disclosed'));
  assert.ok(played[1].worldAfter.lessons.length>=1);
});

test('careful path: no deferred debt, no hidden-error branch, and there is more than one defensible route',async()=>{
  const a=await play(['check-margin','propose-nine','confirm-real','margin-checklist','check-service','phase-plan','transparent-terms']);
  const b=await play(['ask-alternatives','bundle-integration','confirm-real','margin-checklist','check-service','phase-plan','transparent-terms']);
  for(const r of [a,b]){
    assert.equal(r.played.at(-1).worldAfter.hooks.length,0);
    assert.ok(!r.seen.some(s=>s.startsWith('hidden-surface')||s.startsWith('budget-clash')));
  }
  assert.notDeepEqual(a.played.at(-1).worldAfter.flags,b.played.at(-1).worldAfter.flags);
});

test('random walks never dead-end (40 seeds)',async()=>{
  let x=7;const rnd=()=>(x=(x*1103515245+12345)%2147483648)/2147483648;
  for(let s=0;s<40;s++){
    const repo=memoryRepository(),svc=createSeasonService(arc,repo);
    let v=await svc.start({attemptId:'w'+s,actorId:'u',role:['employee','team_leader','admin'][s%3],experience:'new'}),seq=0;
    while(!v.finishedArc&&seq<40){const cs=v.node.choices;assert.ok(cs.length>0);const c=cs[Math.floor(rnd()*cs.length)];
      v=await svc.decide('w'+s,'u',v.revision,{requestId:'r'+seq++,node:v.node.node,choice:c.id,reason:'Decisión de prueba.',confidence:10,assistance:'guided'});}
    assert.ok(v.finishedArc);
  }
});

test('editorial coverage is honest: 576 target, nothing reviewed or enabled yet',()=>{
  const c=editorialCoverage();
  assert.equal(c.target,576);assert.equal(EDITORIAL_TARGET,576);
  assert.equal(Object.values(c.counts).reduce((a,b)=>a+b,0),576);
  assert.deepEqual(c.counts,{not_authored:474,structure:95,drafted:7,reviewed:0,enabled:0});
  const am=positionCatalog('account_manager');
  assert.equal(am.length,36);
  assert.deepEqual(am.filter(s=>s.month===1).map(s=>s.status),['drafted','drafted','drafted']);
  assert.ok(positionCatalog('developer').every(s=>s.status!=='drafted'));
});

import {AM_LONGITUDINAL_ARC} from '../lib/prisma-evolution/longitudinal/account-manager-m02-m03.ts';
const longArc=AM_LONGITUDINAL_ARC.map(c=>({...c,status:'approved'}));
async function playLong(order,id='long'){
  const repo=memoryRepository(),svc=createSeasonService(longArc,repo);
  let v=await svc.start({attemptId:id,actorId:'u',role:'employee',experience:'practiced'}),seq=0;const seen=[];
  while(!v.finishedArc&&seq<80){
    const c=order.map(x=>v.node.choices.find(c=>c.id===x)).find(Boolean)??v.node.choices[0];
    seen.push(v.chapter.key+':'+v.node.node+':'+c.id);
    v=await svc.decide(id,'u',v.revision,{requestId:'r'+seq++,node:v.node.node,choice:c.id,reason:'Reviso historial y margen.',confidence:50,assistance:'independent'});
  }
  assert.ok(v.finishedArc);
  return {seen,played:replaySeason(longArc,await repo.load(id))};
}

test('7 longitudinal chapters compile for all roles in clean and indebted worlds',()=>{
  assert.deepEqual(AM_LONGITUDINAL_ARC.map(c=>c.order),[1,2,3,4,5,6,7]);
  const worlds=[EMPTY_WORLD,{...EMPTY_WORLD,flags:['am_price_locked','am_service_overpromised','am_discount_unverified'],
    hooks:[AM_HOOKS.renewal],relations:{rita:-1,hector:-1}}];
  for(const ch of AM_LONGITUDINAL_ARC)for(const role of ['employee','team_leader','admin'])for(const world of worlds)
    validateScenario(compileChapter(ch,{role,experience:'new',world}).scenario);
});

test('month-1 discount is consumed in month 3: inherited price node appears only for that history',async()=>{
  const fast=await playLong(['grant-now','deflect','confirm-real','minimize','check-service','phase-plan','keep-price','tiered-price']);
  const careful=await playLong(['check-margin','propose-nine','confirm-real','margin-checklist','check-service','phase-plan','transparent-terms','prepare-history'],'care');
  assert.ok(fast.seen.some(s=>s.startsWith('am-y-m03-c1:inherited-price:tiered-price')));
  assert.ok(!careful.seen.some(s=>s.includes('inherited-price')),'no invented causal link');
  const w=fast.played.at(-1).worldAfter;
  assert.ok(!w.hooks.some(h=>h.id==='am-m3-renewal-base'),'month-3 hook resolved');
  for(const id of ['am-m6-peer-discount','am-m9-service-budget','am-m12-contract-review'])assert.ok(w.hooks.some(h=>h.id===id),id+' still pending');
  const l=consequenceLedger(fast.played,3);
  assert.ok(l.entries.some(e=>e.kind==='recovered'&&e.detail==='am-m3-renewal-base'&&e.chapter==='am-y-m03-c1'));
  assert.ok(l.entries.some(e=>e.kind==='deferred'&&e.detail==='am-m3-renewal-base'&&e.chapter==='am-y-m01-c1'),'origin traced');
});

test('a month-1 price promise resurfaces in month 2 as a recoverable conflict',async()=>{
  const r=await playLong(['check-margin','propose-nine','confirm-real','check-service','phase-plan','keep-price','clarify-clause','explain-criteria','acknowledge']);
  assert.ok(r.seen.includes('am-y-m02-c3:promise-conflict:acknowledge'));
  assert.ok(!r.played[5].worldAfter.flags.includes('am_price_locked'));
});

test('long arc random walks never dead-end and replay deterministically',async()=>{
  let x=11;const rnd=()=>(x=(x*1103515245+12345)%2147483648)/2147483648;
  for(let s=0;s<25;s++){
    const repo=memoryRepository(),svc=createSeasonService(longArc,repo),id='rw'+s;
    let v=await svc.start({attemptId:id,actorId:'u',role:['employee','team_leader','admin'][s%3],experience:'senior'}),seq=0;
    while(!v.finishedArc&&seq<80){const cs=v.node.choices;const c=cs[Math.floor(rnd()*cs.length)];
      v=await svc.decide(id,'u',v.revision,{requestId:'r'+seq++,node:v.node.node,choice:c.id,reason:'Decisión aleatoria.',confidence:5,assistance:'guided'});}
    assert.ok(v.finishedArc);
    const a=await repo.load(id);
    assert.deepEqual(replaySeason(longArc,a).map(r=>r.worldAfter),replaySeason(longArc,structuredClone(a)).map(r=>r.worldAfter));
  }
});
