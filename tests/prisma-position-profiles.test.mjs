import test from 'node:test';
import assert from 'node:assert/strict';
import {POSITION_WEIGHTS} from '../lib/career-guidance.ts';
import {compileChapter,EMPTY_WORLD} from '../lib/prisma-evolution/narrative/compiler.ts';
import {createSeasonService,memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {replaySeason} from '../lib/prisma-evolution/narrative/season-runtime.ts';
import {POSITION_PROFILES,DIFFICULTY_LEVELS,LONG_SHADOW_MONTHS} from '../lib/prisma-evolution/position-profiles.ts';
import {POSITION_TREE_KEYS,positionArc,positionTreeManifest,traceLongShadow,longShadowFlag} from '../lib/prisma-evolution/position-trees.ts';

test('16 profiles have distinct company, cast, KPIs, ethics, rubric and long shadow',()=>{
  assert.deepEqual(Object.keys(POSITION_PROFILES).sort(),Object.keys(POSITION_WEIGHTS).sort());
  const all=Object.values(POSITION_PROFILES);
  for(const field of ['company','ethical'])assert.equal(new Set(all.map(p=>p[field])).size,16,field);
  assert.equal(new Set(all.flatMap(p=>p.cast.map(c=>c.name))).size,48);
  assert.equal(new Set(all.flatMap(p=>p.kpis)).size,48);
  assert.equal(new Set(all.flatMap(p=>p.rubric)).size,48);
  assert.equal(new Set(all.flatMap(p=>p.longShadow.echoes)).size,64);
});

test('node-level text differs per position at every stage (no token-swap)',()=>{
  for(let stage=0;stage<6;stage++){
    const texts=POSITION_TREE_KEYS.map(k=>JSON.stringify(positionArc(k)[stage].nodes.map(n=>n.title)));
    assert.equal(new Set(texts).size,16,'stage '+(stage+1));
  }
  for(const k of POSITION_TREE_KEYS){
    const arc=positionArc(k), checkpoint=arc[1].nodes.find(n=>n.id==='checkpoint');
    assert.match(checkpoint.title['es-MX'],new RegExp(POSITION_PROFILES[k].ethical.slice(0,20)));
  }
});

test('six named difficulty levels map to stages and options grow with level',()=>{
  const m=positionTreeManifest();
  for(const row of m)assert.deepEqual(row.levels,Object.values(DIFFICULTY_LEVELS).map(l=>l.name));
  for(const k of POSITION_TREE_KEYS){
    const counts=positionArc(k).map(ch=>ch.nodes.reduce((n,x)=>n+x.choices.length,0));
    for(let i=1;i<counts.length;i++)assert.ok(counts[i]>=counts[i-1],k+' stage '+(i+1));
    assert.ok(counts[5]>counts[0]);
  }
});

async function play(position,shortcut){
  const arc=positionArc(position).map(ch=>({...ch,status:'approved'}));
  const repo=memoryRepository(),service=createSeasonService(arc,repo);
  let view=await service.start({attemptId:'a',actorId:'u',role:'employee',experience:'practiced'}),seq=0;
  while(!view.finishedArc&&seq<80){
    const c=view.node.choices.find(c=>shortcut&&view.chapter.order===1&&c.id==='accelerate')??view.node.choices[0];
    view=await service.decide('a','u',view.revision,{requestId:'r'+seq++,node:view.node.node,choice:c.id,reason:'Analizo el impacto.',confidence:50,assistance:'independent'});
  }
  return replaySeason(arc,await repo.load('a'));
}

test('month-1 shortcut is traced to its event and echoes in months 3/6/9/12 without spoilers',async()=>{
  for(const k of ['account_manager','developer','manager_team_lead']){
    const fast=await play(k,true), careful=await play(k,false);
    const t=traceLongShadow(k,fast,6);
    assert.equal(t.planted,true);
    assert.equal(t.origin.chapter,'position-'+k+'-s1');
    assert.equal(t.origin.choice,'accelerate');
    assert.deepEqual(t.echoes.map(e=>e.month),[3,6],'future months hidden');
    assert.equal(traceLongShadow(k,fast,12).echoes.length,LONG_SHADOW_MONTHS.length);
    assert.equal(traceLongShadow(k,careful,12).planted,false,'no causal link invented');
    assert.ok(fast.at(-1).worldAfter.flags.includes(longShadowFlag(k)));
    // determinism: replaying the same attempt yields identical lineage
    assert.deepEqual(traceLongShadow(k,fast,12),traceLongShadow(k,await play(k,true),12));
  }
});

test('enriched chapters still compile for every role/experience',()=>{
  for(const k of POSITION_TREE_KEYS)for(const ch of positionArc(k))
    for(const role of ['employee','team_leader','admin'])compileChapter(ch,{role,experience:'senior',world:EMPTY_WORLD});
});
