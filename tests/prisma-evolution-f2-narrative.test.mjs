import test from 'node:test';
import assert from 'node:assert/strict';
import {replay} from '../lib/detroid/engine.ts';
import {DETROID_CHAPTER_INVENTORY} from '../lib/detroid/scenarios/index.ts';
import {EMPTY_WORLD,compileChapter,foldWorld} from '../lib/prisma-evolution/narrative/compiler.ts';
import {SEASON_01} from '../lib/prisma-evolution/narrative/season-01.ts';
import {SEASON_02} from '../lib/prisma-evolution/narrative/season-02.ts';
import {PRISMA_ARC} from '../lib/prisma-evolution/narrative/arc.ts';
import {createSeasonService,memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {PERSONAS} from '../lib/prisma-evolution/narrative/cast.ts';
import {chapterFingerprint,compareAttempts,exploreChapter,localizationCoverage,reflect,replaySeason,semesterReview,yearReview} from '../lib/prisma-evolution/narrative/season-runtime.ts';
import {EDITORIAL_LOCK,MONTHLY_CATALOG} from '../lib/prisma-evolution/narrative/catalog.ts';

const ROLES=['employee','team_leader','admin'];
const cmd=(node,choice,i)=>({node,choice,requestId:'r'+i+'-'+node+'-'+choice,reason:'Ponderé riesgos, datos y personas afectadas.',confidence:60,assistance:'independent'});

function chapterRoutes(scenario){
  const out=[];
  (function visit(h){
    const s=replay(scenario,h);
    if(s.finished){out.push({commands:h,state:s});return;}
    const node=scenario.nodes.find(n=>n.id===s.node);
    const eligible=node.choices.filter(c=>Object.entries(c.minimumMetrics??{}).every(([k,v])=>s.metrics[k]>=v));
    assert.ok(eligible.length>0,'dead end at '+node.id);
    for(const c of eligible)visit([...h,cmd(node.id,c.id,h.length)]);
  })([]);
  return out;
}

/** Full season enumeration: every route of ch1 → each resulting world → every route of ch2 → ... */
function seasonRoutes(role,experience){
  let frontier=[{world:EMPTY_WORLD,runs:[],visited:[]}];
  for(const ch of SEASON_01){
    const next=[];const cache=new Map();
    for(const f of frontier){
      const compiled=compileChapter(ch,{role,experience,world:f.world});
      if(!cache.has(compiled.scenario.id))cache.set(compiled.scenario.id,chapterRoutes(compiled.scenario));
      for(const r of cache.get(compiled.scenario.id)){
        next.push({world:foldWorld(ch,compiled,r.state,f.world),
          runs:[...f.runs,{chapterKey:ch.key,scenarioId:compiled.scenario.id,version:compiled.scenario.version,commands:r.commands}],
          visited:[...f.visited,...r.state.events.map(e=>ch.key+':'+e.node)]});
      }
    }
    frontier=next;
  }
  return frontier;
}

const ALL=Object.fromEntries(ROLES.map(r=>[r,seasonRoutes(r,'practiced')]));

test('legacy Detroid inventory (8 stages × 3 chapters) is untouched',()=>{
  assert.equal(DETROID_CHAPTER_INVENTORY.length,24);
  assert.equal(DETROID_CHAPTER_INVENTORY[0].scenarioId,'account-in-risk');
  assert.equal(new Set(DETROID_CHAPTER_INVENTORY.map(x=>x.stageId)).size,8);
});

for(const role of ROLES){
  test(role+': every season route compiles, terminates and replays deterministically',()=>{
    const routes=ALL[role];
    assert.ok(routes.length>100,'expected branching, got '+routes.length);
    const sample=routes[Math.floor(routes.length/2)];
    const replayed=replaySeason(SEASON_01,{attemptId:'a',role,experience:'practiced',runs:sample.runs,comparisonAuthorized:false});
    assert.equal(replayed.length,3);
    assert.ok(replayed.every(x=>x.state.finished));
    assert.deepEqual(replayed.at(-1).worldAfter,sample.world);
  });
}

test('chapter 1 decisions change which situations exist in chapters 2 and 3',()=>{
  const visits=new Set(ALL.employee.flatMap(r=>r.visited));
  for(const n of ['pe-s01-c2:deadline-collision','pe-s01-c2:audit-question','pe-s01-c3:ceo-escalation','pe-s01-c3:resignation-signal','pe-s01-c1:recovery'])
    assert.ok(visits.has(n),'conditional node never reached: '+n);
  const withPromise=ALL.employee.filter(r=>r.runs[0].commands.some(c=>c.choice==='back-raul'));
  const without=ALL.employee.filter(r=>!r.runs[0].commands.some(c=>c.choice==='back-raul'));
  assert.ok(without.every(r=>!r.visited.includes('pe-s01-c2:deadline-collision')));
  // Recovering in ch1 (own-it) clears the promise, so the collision never happens.
  const recovered=withPromise.filter(r=>r.runs[0].commands.some(c=>c.choice==='own-it'));
  assert.ok(recovered.length && recovered.every(r=>!r.visited.includes('pe-s01-c2:deadline-collision')));
  assert.ok(withPromise.some(r=>r.visited.includes('pe-s01-c2:deadline-collision')));
});

test('same role does not mean same story: many distinct compiled variants and end worlds',()=>{
  for(const role of ROLES){
    const variants=new Set(ALL[role].map(r=>r.runs.map(x=>x.scenarioId).join('|')));
    const ends=new Set(ALL[role].map(r=>r.world.flags.join(',')));
    assert.ok(variants.size>=10,role+' variants '+variants.size);
    assert.ok(ends.size>=20,role+' end states '+ends.size);
  }
});

test('role-specific scenarios: each role has a distinct entry point and exclusive choices',()=>{
  const starts=ROLES.map(role=>compileChapter(SEASON_01[1],{role,experience:'practiced',world:EMPTY_WORLD}).scenario.start);
  assert.deepEqual(starts,['queue','staffing','budget-call']);
  const c1=Object.fromEntries(ROLES.map(role=>[role,compileChapter(SEASON_01[0],{role,experience:'practiced',world:EMPTY_WORLD})]));
  const has=(c,node,id)=>c.scenario.nodes.find(n=>n.id===node).choices.some(x=>x.id===id);
  assert.ok(has(c1.admin,'billing','fix-process') && !has(c1.employee,'billing','fix-process'));
  assert.ok(has(c1.team_leader,'pressure','rebalance-team') && !has(c1.employee,'pressure','rebalance-team'));
});

test('mistakes open recovery paths and lessons, not only penalties',()=>{
  const hidden=ALL.employee.filter(r=>r.runs[0].commands.some(c=>c.choice==='silent-credit'));
  assert.ok(hidden.some(r=>r.world.flags.includes('billing_error_disclosed')),'hidden error must be recoverable later');
  assert.ok(hidden.every(r=>r.world.lessons.length>0));
  const coverUp=ALL.employee.filter(r=>r.runs[1].commands.some(c=>c.choice==='call-it-adjustment'));
  assert.ok(coverUp.some(r=>r.runs[2].commands.some(c=>c.choice==='preempt-disclosure')));
});

test('future hooks are planted for later months and match the catalog',()=>{
  const hooks=new Set(ROLES.flatMap(r=>ALL[r].flatMap(x=>x.world.hooks.map(h=>h.id))));
  const consumed=new Set(MONTHLY_CATALOG.flatMap(m=>m.consumesHooks));
  assert.ok(hooks.size>=6);
  for(const h of hooks)assert.ok(consumed.has(h),'hook without catalog month: '+h);
});

test('persistent characters change with decisions',()=>{
  const ids=new Set(PERSONAS.map(p=>p.id));
  const touched=new Set(ALL.admin.flatMap(r=>Object.keys(r.world.relations)));
  for(const t of touched)assert.ok(ids.has(t),'unknown persona '+t);
  const marina=new Set(ALL.employee.map(r=>r.world.relations.marina??0));
  assert.ok(marina.size>=4);
});

test('reflection explains unknowns, delayed effects and next step',()=>{
  const r=ALL.employee.find(x=>x.runs[0].commands.some(c=>c.choice==='back-raul')&&x.runs[0].commands.some(c=>c.choice==='commit-anyway'));
  const played=replaySeason(SEASON_01,{attemptId:'a',role:'employee',experience:'practiced',runs:r.runs,comparisonAuthorized:false});
  const ref=reflect(SEASON_01,played[0]);
  assert.ok(ref.delayedConsequences>=1);
  assert.ok(ref.prompts.some(p=>p.includes('capacidad real de soporte')));
  assert.ok(ref.lessons.length>=2);
  assert.ok(ref.recommendation.length>10);
});

test('attempt comparison requires authorisation and reports divergence',()=>{
  const [x,y]=[ALL.employee[0],ALL.employee.at(-1)];
  const A={attemptId:'a',role:'employee',experience:'practiced',runs:x.runs,comparisonAuthorized:true};
  const B={...A,attemptId:'b',runs:y.runs};
  assert.throws(()=>compareAttempts(SEASON_01,A,{...B,comparisonAuthorized:false}),/COMPARISON_NOT_AUTHORIZED/);
  const cmp=compareAttempts(SEASON_01,A,B);
  assert.equal(cmp.chapters.length,3);
  assert.equal(cmp.chapters[0].divergedAt,'brief');
});

test('tampered variant or draft content is rejected',()=>{
  const r=ALL.employee[0];
  const bad={attemptId:'a',role:'admin',experience:'practiced',runs:r.runs,comparisonAuthorized:false};
  assert.throws(()=>replaySeason(SEASON_01,bad),/VARIANT_MISMATCH|INVALID_TRANSITION/);
  const draft=[{...SEASON_01[0],status:'draft'},...SEASON_01.slice(1)];
  assert.throws(()=>replaySeason(draft,{...bad,role:'employee'}),/CHAPTER_NOT_PLAYABLE/);
});

test('editorial lock: approved content cannot change without a version bump',()=>{
  for(const ch of PRISMA_ARC){
    const lock=EDITORIAL_LOCK[ch.key];
    assert.equal(lock.version,ch.contentVersion);
    assert.equal(chapterFingerprint(ch),lock.fingerprint,ch.key+' changed: bump contentVersion and add a new lock');
  }
});

test('catalog: 12 months, only month 1 implemented, honest status',()=>{
  assert.deepEqual(MONTHLY_CATALOG.map(m=>m.month),[1,2,3,4,5,6,7,8,9,10,11,12]);
  assert.deepEqual(MONTHLY_CATALOG.filter(m=>m.status==='implemented').map(m=>m.month),[1,2,3,4,5,6,7,8,9,10,11,12]);
  assert.deepEqual(MONTHLY_CATALOG.flatMap(m=>m.chapterKeys),PRISMA_ARC.map(c=>c.key));
  for(const m of MONTHLY_CATALOG){
    assert.equal(m.status==='planned',m.chapterKeys.length===0);
    assert.equal(m.chapterKeys.length,3);
    assert.ok(m.competencies.length&&m.keyDecisions.length&&m.consequences.length);
  }
});

test('localization: English covers every string of the 36 chapters, with no stale keys',()=>{
  const en=localizationCoverage(PRISMA_ARC,'en');
  assert.ok(en.total>500);
  assert.deepEqual(en.missing,[],'untranslated: '+en.missing.slice(0,5).join(', '));
  assert.equal(en.ratio,1);
  for(const ch of PRISMA_ARC){
    const valid=new Set(ch.nodes.flatMap(n=>['n.'+n.id,...n.choices.flatMap(c=>['c.'+n.id+'.'+c.id,...(c.carry?.lesson?['l.'+n.id+'.'+c.id]:[])])]));
    for(const k of Object.keys(EN_OVERLAY.chapters[ch.key]??{}))assert.ok(valid.has(k),'stale translation key '+ch.key+':'+k);
  }
  for(const ch of PRISMA_ARC)for(const n of ch.nodes)for(const u of n.unknowns??[])assert.ok(EN_UNKNOWNS[u],'unknown not translated: '+u);
});

/** Arc enumeration deduplicated by world: distinct histories, not repeated identical ones. */
function arcWorlds(role){
  let frontier=new Map([[JSON.stringify(EMPTY_WORLD),{world:EMPTY_WORLD,runs:[],visited:[]}]]);
  for(const ch of PRISMA_ARC){
    const next=new Map();
    for(const f of frontier.values()){
      const compiled=compileChapter(ch,{role,experience:'practiced',world:f.world});
      for(const r of chapterRoutes(compiled.scenario)){
        const world=foldWorld(ch,compiled,r.state,f.world);
        const key=JSON.stringify(world);
        if(!next.has(key))next.set(key,{world,runs:[...f.runs,{chapterKey:ch.key,scenarioId:compiled.scenario.id,version:compiled.scenario.version,commands:r.commands}],visited:[...f.visited,...r.state.events.map(e=>ch.key+':'+e.node)]});
      }
    }
    // Deterministic stride sample keeps the arc test bounded (~seconds) as months grow.
    const all=[...next.entries()];const cap=6000;const stride=Math.max(1,Math.ceil(all.length/cap));
    // Hash-based pick avoids aligning with choice order (index stride would drop whole branches).
    // FNV-1a's low bit is just the parity of the input, so finish with a murmur3 fmix32 avalanche.
    const pick=k=>{let h=2166136261;for(let i=0;i<k.length;i++){h^=k.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}
      h^=h>>>16;h=Math.imul(h,0x85ebca6b)>>>0;h^=h>>>13;h=Math.imul(h,0xc2b2ae35)>>>0;h^=h>>>16;return h%stride===0;};
    frontier=new Map(all.filter(([k])=>pick(k)));
  }
  return [...frontier.values()];
}
const ARC=Object.fromEntries(ROLES.map(r=>[r,arcWorlds(r)]));

test('season 2: every arc history compiles, terminates and replays across the season boundary',()=>{
  for(const role of ROLES){
    assert.ok(ARC[role].length>200,role+' '+ARC[role].length);
    const sample=ARC[role][Math.floor(ARC[role].length/3)];
    const replayed=replaySeason(PRISMA_ARC,{attemptId:'a',role,experience:'practiced',runs:sample.runs,comparisonAuthorized:false});
    assert.equal(replayed.length,PRISMA_ARC.length);
    assert.deepEqual(replayed.at(-1).worldAfter,sample.world);
  }
});

test('season 2 consumes month-1 hooks: events exist only for histories that planted them',()=>{
  const all=ROLES.flatMap(r=>ARC[r]);
  const s1Hooks=r=>{const w=replaySeason(PRISMA_ARC,{attemptId:'x',role:'employee',experience:'practiced',runs:r.runs.slice(0,3),comparisonAuthorized:false})[2].worldAfter;return w.hooks.map(h=>h.id);};
  const emp=ARC.employee;
  for(const r of emp.slice(0,150)){
    const hooks=s1Hooks(r);
    assert.equal(r.visited.includes('pe-s02-c1:discount-ask'),hooks.includes('m2-discount-precedent'));
    assert.equal(r.visited.includes('pe-s02-c2:tender'),hooks.includes('m2-account-rescue'));
  }
  for(const n of ['pe-s02-c1:discount-ask','pe-s02-c1:scope-ask','pe-s02-c1:attrition','pe-s02-c2:tender','pe-s02-c2:health-check','pe-s02-c3:tomas-pressure'])
    assert.ok(all.some(r=>r.visited.includes(n)),'never reached '+n);
  // Month-2 hooks are settled once lived, and new ones point to later months.
  for(const r of all){
    const ids=r.world.hooks.map(h=>h.id);
    assert.ok(!ids.includes('m2-discount-precedent') && !ids.includes('m2-account-rescue') && !ids.includes('m2-support-attrition'));
    assert.ok(r.world.hooks.every(h=>h.month>=3));
  }
});

test('season 2 cover-up arc: month-1 concealment can still be corrected in month 2',()=>{
  const cover=ROLES.flatMap(r=>ARC[r]).filter(r=>r.visited.includes('pe-s02-c3:tomas-pressure'));
  assert.ok(cover.some(r=>!r.world.flags.includes('cover_story')));
  assert.ok(cover.some(r=>r.runs[5].commands.some(c=>c.choice==='omit-it')));
  assert.ok(ARC.admin.some(r=>r.world.flags.includes('ethics_escalated')));
  assert.ok(!ARC.employee.some(r=>r.world.flags.includes('ethics_escalated')));
});

test('season 2 cast is declared and relations evolve',()=>{
  const ids=new Set(PERSONAS.map(p=>p.id));
  for(const r of ROLES.flatMap(x=>ARC[x]))for(const k of Object.keys(r.world.relations))assert.ok(ids.has(k),k);
  assert.ok(new Set(ARC.employee.map(r=>r.world.relations.paula??0)).size>=3);
});

test('season 3 consumes month-1/2 hooks and leaves only later-month hooks pending',()=>{
  const all=ROLES.flatMap(r=>ARC[r]);
  for(const n of ['pe-s03-c1:due','pe-s03-c1:roadmap-ask','pe-s03-c1:config-break','pe-s03-c2:expansion-offer','pe-s03-c2:win-back','pe-s03-c2:steady'])
    assert.ok(all.some(r=>r.visited.includes(n)),'never reached '+n);
  for(const r of all){
    assert.ok(r.world.hooks.length===0,'unresolved past hook '+r.world.hooks.map(h=>h.id));
    // Integration was promised in month 1 iff the due date arrives in month 3.
    const promised=r.runs[0].commands.some(c=>c.choice==='full-scope');
    assert.equal(r.visited.includes('pe-s03-c1:due'),promised);
  }
  assert.ok(all.some(r=>r.world.flags.includes('lumen_returned')),'lost account must be recoverable');
  assert.deepEqual(new Set(ROLES.map(role=>compileChapter(PRISMA_ARC[8],{role,experience:'practiced',world:EMPTY_WORLD}).scenario.start)).size,3);
});

const cmdFor=(view,i)=>({node:view.node.node,choice:view.node.choices[i%view.node.choices.length].id,requestId:'svc-'+view.revision,reason:'Elegí con base en la evidencia disponible.',confidence:70,assistance:'independent'});

test('service: plays the whole arc through the repository port with reflections',async()=>{
  const svc=createSeasonService(PRISMA_ARC,memoryRepository());
  let v=await svc.start({attemptId:'att-1',actorId:'user-a',role:'team_leader',experience:'new'});
  assert.equal(v.chapter.key,'pe-s01-c1');
  let reflections=0,steps=0;
  while(!v.finishedArc){
    const r=await svc.decide('att-1','user-a',v.revision,cmdFor(v,steps++));
    if(r.reflection)reflections++;
    v=r;
    assert.ok(steps<200);
  }
  assert.equal(reflections,PRISMA_ARC.length);
  assert.equal(v.chapter.order,PRISMA_ARC.length);
});

test('service: ownership, stale revision and idempotent replay are enforced',async()=>{
  const repo=memoryRepository();const svc=createSeasonService(PRISMA_ARC,repo);
  const v=await svc.start({attemptId:'att-2',actorId:'user-a',role:'employee',experience:'senior'});
  await assert.rejects(svc.view('att-2','user-b'),/ATTEMPT_NOT_FOUND/);
  const c=cmdFor(v,0);
  const v2=await svc.decide('att-2','user-a',v.revision,c);
  await assert.rejects(svc.decide('att-2','user-a',v.revision,c),/REVISION_CONFLICT/);
  await assert.rejects(svc.decide('att-2','user-a',v2.revision,{...c,requestId:'other'}),/STALE_DECISION|INVALID_TRANSITION/);
  const stored=await repo.load('att-2');
  assert.deepEqual(Object.keys(stored).sort(),['attemptId','comparisonAuthorized','experience','ownerId','revision','role','runs']);
});

test('season 4: the audit examines what each history actually did',()=>{
  const all=ROLES.flatMap(r=>ARC[r]);
  for(const n of ['pe-s04-c1:credit-review','pe-s04-c1:inconsistency','pe-s04-c1:clean-sample','pe-s04-c2:consequence','pe-s04-c2:controls-design'])
    assert.ok(all.some(r=>r.visited.includes(n)),'never reached '+n);
  for(const r of all){
    const hidMonth1=r.runs[0].commands.some(c=>c.choice==='silent-credit');
    const reachedAudit=r.visited.includes('pe-s04-c1:credit-review')||r.visited.includes('pe-s04-c1:inconsistency');
    assert.equal(reachedAudit,hidMonth1,'audit must target exactly the histories with a silent credit');
    assert.ok(!r.world.hooks.some(h=>h.month<=4));
    assert.ok(!r.world.flags.includes('cover_story')||r.world.flags.includes('audit_finding_severe'),'a surviving cover story must surface as a severe finding');
  }
  // Correcting late (month 1–3 disclosure) yields a lighter finding than never correcting.
  const late=all.filter(r=>r.visited.includes('pe-s04-c1:credit-review')&&r.runs[9].commands.some(c=>c.choice==='show-disclosure'));
  assert.ok(late.length&&late.every(r=>r.world.flags.includes('audit_finding_minor')));
  // Role-exclusive responses to a surviving cover story (directed world, not sampled).
  const covered={...EMPTY_WORLD,flags:['billing_error_hidden','cover_story'],hooks:[{id:'m4-billing-audit',month:4,summary:{'es-MX':'x'}},{id:'m4-cover-story',month:4,summary:{'es-MX':'x'}}]};
  const choicesAt=role=>compileChapter(PRISMA_ARC[9],{role,experience:'practiced',world:covered}).scenario.nodes.find(n=>n.id==='inconsistency').choices.map(c=>c.id);
  assert.ok(choicesAt('admin').includes('self-report')&&!choicesAt('employee').includes('self-report'));
  assert.ok(choicesAt('team_leader').includes('protect-team-truth')&&!choicesAt('admin').includes('protect-team-truth'));
});

test('season 5: quality debt from rushed months returns, scale hits only expanded accounts',()=>{
  const all=ROLES.flatMap(r=>ARC[r]);
  for(const n of ['pe-s05-c1:debt-surfaces','pe-s05-c1:scale-break','pe-s05-c1:stable-ops','pe-s05-c2:pilot-result','pe-s05-c2:manual-path'])
    assert.ok(all.some(r=>r.visited.includes(n)),'never reached '+n);
  for(const r of all){
    const rushed=r.runs[6].commands.some(c=>c.choice==='crunch'||c.choice==='patch-and-go')||r.runs[7].commands.some(c=>c.choice==='take-all');
    assert.equal(r.visited.includes('pe-s05-c1:debt-surfaces'),rushed,'debt must come exactly from month-3 shortcuts');
  }
  const starts=ROLES.map(role=>compileChapter(PRISMA_ARC[13],{role,experience:'practiced',world:EMPTY_WORLD}).scenario.start);
  assert.deepEqual(starts,['proposal','proposal','investment-case']);
});

import {RETIRED_LOCK,RETIRED_VERSIONS,S04_C2_V1,versionResolver} from '../lib/prisma-evolution/narrative/history.ts';

test('version registry: retired versions are exact, frozen and only replay',()=>{
  for(const lock of RETIRED_LOCK){
    const ch=RETIRED_VERSIONS.find(c=>c.key===lock.key&&c.contentVersion===lock.version);
    assert.ok(ch&&ch.status==='retired');
    assert.equal(chapterFingerprint(ch),lock.fingerprint,'retired '+lock.key+'@'+lock.version+' changed');
  }
  assert.throws(()=>versionResolver(PRISMA_ARC,[...RETIRED_VERSIONS,S04_C2_V1]),/DUPLICATE_CHAPTER_VERSION/);
  // An attempt stored while pe-s04-c2 was v1 keeps replaying with v1 semantics.
  const idx=PRISMA_ARC.findIndex(c=>c.key==='pe-s04-c2');
  const all=ROLES.flatMap(role=>ARC[role].map(r=>({role,r})));
  const coverBefore=({role,r})=>replaySeason(PRISMA_ARC,{attemptId:'p',role,experience:'practiced',comparisonAuthorized:false,runs:r.runs.slice(0,idx)}).at(-1).worldAfter.flags.includes('cover_story');
  const hit=all.filter(({r})=>r.runs[idx].commands.some(c=>c.choice==='testify-honestly')).find(coverBefore);
  assert.ok(hit,'need a history that kept the cover story and then testified');
  const legacy={attemptId:'old',role:hit.role,experience:'practiced',comparisonAuthorized:false,
    runs:hit.r.runs.slice(0,idx+1).map((run,i)=>i===idx?{...run,version:1}:run)};
  assert.throws(()=>replaySeason(PRISMA_ARC,legacy),/VARIANT_MISMATCH/);
  const oldWorld=replaySeason(PRISMA_ARC,legacy,versionResolver()).at(-1).worldAfter;
  const newWorld=replaySeason(PRISMA_ARC,{...legacy,runs:hit.r.runs.slice(0,idx+1)}).at(-1).worldAfter;
  assert.ok(oldWorld.flags.includes('cover_story'),'v1 semantics preserved');
  assert.ok(!newWorld.flags.includes('cover_story'),'v2 semantics applied to new attempts');
});

test('service starts new attempts on current versions even with a resolver',async()=>{
  const svc=createSeasonService(PRISMA_ARC,memoryRepository(),'es-MX',versionResolver());
  const v=await svc.start({attemptId:'att-v',actorId:'u',role:'admin',experience:'new'});
  assert.equal(v.chapter.key,PRISMA_ARC[0].key);
});

test('season 6: vendor outage exactly for histories that delegated to Vela',()=>{
  const all=ROLES.flatMap(r=>ARC[r]);
  const i3=PRISMA_ARC.findIndex(c=>c.key==='pe-s03-c1'),i5=PRISMA_ARC.findIndex(c=>c.key==='pe-s05-c2');
  for(const n of ['pe-s06-c1:vendor-down','pe-s06-c1:internal-cause','pe-s06-c2:conflict','pe-s06-c2:sla-table'])
    assert.ok(all.some(r=>r.visited.includes(n)),'never reached '+n);
  for(const r of all){
    const delegated=r.runs[i3].commands.some(c=>c.choice==='scope-integration')||r.runs[i5].commands.some(c=>['approve-tool','pilot'].includes(c.choice)&&r.visited.includes('pe-s05-c2:pilot-result'));
    assert.equal(r.visited.includes('pe-s06-c1:vendor-down'),delegated);
  }
});

test('season 7: the semester review is built from the accumulated record',()=>{
  const all=ROLES.flatMap(role=>ARC[role].map(r=>({role,r})));
  const i7=PRISMA_ARC.findIndex(c=>c.key==='pe-s07-c1');
  for(const n of ['pe-s07-c1:blame-mirror','pe-s07-c1:recognition','pe-s07-c2:peer','pe-s07-c2:direct-report','pe-s07-c2:leader-review'])
    assert.ok(all.some(({r})=>r.visited.includes(n)),'never reached '+n);
  for(const {role,r} of all.slice(0,400)){
    const before=replaySeason(PRISMA_ARC,{attemptId:'p',role,experience:'practiced',comparisonAuthorized:false,runs:r.runs.slice(0,i7)}).at(-1).worldAfter;
    assert.equal(r.visited.includes('pe-s07-c1:blame-mirror'),before.flags.includes('blame_culture'));
  }
});

test('semester review compares months 1–3 with 4–6 from replayed evidence only',()=>{
  const {role,r}={role:'team_leader',r:ARC.team_leader[7]};
  const played=replaySeason(PRISMA_ARC,{attemptId:'s',role,experience:'practiced',comparisonAuthorized:false,runs:r.runs});
  const review=semesterReview(played);
  assert.equal(review.first.chapters,9);
  assert.equal(review.second.chapters,9);
  assert.ok(review.first.decisions>0&&review.second.decisions>0);
  assert.ok(review.observations.length>=1);
  assert.throws(()=>semesterReview(played.slice(0,10)),/SEMESTER_INCOMPLETE/);
  // Same inputs, same review: no hidden state.
  assert.deepEqual(semesterReview(replaySeason(PRISMA_ARC,{attemptId:'s2',role,experience:'practiced',comparisonAuthorized:false,runs:r.runs})),review);
});

test('service surfaces the semester review exactly when month 6 closes',async()=>{
  const svc=createSeasonService(PRISMA_ARC,memoryRepository());
  let v=await svc.start({attemptId:'att-sem',actorId:'u',role:'employee',experience:'practiced'});
  const seen=[];let n=0;
  while(!v.finishedArc){const r=await svc.decide('att-sem','u',v.revision,cmdFor(v,n++));if(r.semester)seen.push(r.chapter.key);v=r;}
  assert.deepEqual(seen,['pe-s07-c1']);
});

test('season 8: rotation only if requested in month 7; bridge case is the adjacent role',()=>{
  const all=ROLES.flatMap(r=>ARC[r]);
  const i7=PRISMA_ARC.findIndex(c=>c.key==='pe-s07-c3');
  for(const r of all){
    const asked=r.runs[i7].commands.some(c=>c.choice==='explore-role');
    assert.equal(r.visited.includes('pe-s08-c1:rotation-offer'),asked);
  }
  const i=PRISMA_ARC.findIndex(c=>c.key==='pe-s08-c2');
  assert.deepEqual(ROLES.map(role=>compileChapter(PRISMA_ARC[i],{role,experience:'practiced',world:EMPTY_WORLD}).scenario.start),['as-leader','as-admin','as-frontline']);
});

test('exploration: same world, other perspective, read-only and never the own role',async()=>{
  const r=ARC.employee.find(x=>x.runs[0].commands.some(c=>c.choice==='audit-billing'));
  const attempt={attemptId:'e',role:'employee',experience:'practiced',comparisonAuthorized:false,runs:r.runs};
  const before=JSON.stringify(attempt);
  const start=exploreChapter(PRISMA_ARC,attempt,'pe-s01-c1','admin',[]);
  assert.equal(start.node.node,'brief');
  assert.ok(start.exclusiveChoices.some(x=>x.node==='billing'&&x.choices.includes('fix-process')),'admin-only option must be revealed');
  const path=[cmd('brief','audit-billing',0),cmd('billing','fix-process',1),cmd('commit','conditional-plan',2)];
  const done=exploreChapter(PRISMA_ARC,attempt,'pe-s01-c1','admin',path);
  assert.ok(done.metricDelta&&done.explored.length===3&&done.original.length>0);
  assert.equal(JSON.stringify(attempt),before,'attempt untouched');
  assert.throws(()=>exploreChapter(PRISMA_ARC,attempt,'pe-s01-c1','employee',[]),/INVALID_EXPLORATION/);
  const partial={...attempt,runs:attempt.runs.slice(0,1).map(x=>({...x,commands:x.commands.slice(0,1)}))};
  assert.throws(()=>exploreChapter(PRISMA_ARC,partial,'pe-s01-c1','admin',[]),/EXPLORATION_FORBIDDEN/);
  // Through the service: revision does not move.
  const repo=memoryRepository();const svc=createSeasonService(PRISMA_ARC,repo);
  let v=await svc.start({attemptId:'ex',actorId:'u',role:'employee',experience:'practiced'});
  let n=0;while(v.chapter.order===1){v=await svc.decide('ex','u',v.revision,cmdFor(v,n++));}
  const rev=(await repo.load('ex')).revision;
  await svc.explore('ex','u','pe-s01-c1','team_leader',[]);
  assert.equal((await repo.load('ex')).revision,rev);
  await assert.rejects(svc.explore('ex','other','pe-s01-c1','team_leader',[]),/ATTEMPT_NOT_FOUND/);
});

test('season 9: the crisis is the one each history made likely',()=>{
  const all=ROLES.flatMap(r=>ARC[r]);
  const i=PRISMA_ARC.findIndex(c=>c.key==='pe-s09-c1');
  for(const n of ['audit-leak','error-pile','vendor-strikes-back','external-cause'])
    assert.ok(all.some(r=>r.visited.includes('pe-s09-c1:'+n)),'never reached '+n);
  for(const r of all){
    const prior=new Set(r.visited.slice(0,r.visited.findIndex(v=>v.startsWith('pe-s09-c1:'))));
    const severe=r.runs.slice(0,i).some(run=>run.commands.some(c=>['minimal-answer','stick-to-story'].includes(c.choice)));
    if(r.visited.includes('pe-s09-c1:external-cause'))assert.ok(!severe,'a history with a severe hidden finding cannot get a blameless crisis');
    assert.ok(prior.size>0);
  }
});

test('season 10: each past commitment shows up as a bill exactly when it exists',()=>{
  const all=ROLES.flatMap(role=>ARC[role].map(r=>({role,r})));
  const i=PRISMA_ARC.findIndex(c=>c.key==='pe-s10-c1');
  for(const n of ['crisis-bill','expansion-bill','vendor-bill'])assert.ok(all.some(({r})=>r.visited.includes('pe-s10-c1:'+n)),'never reached '+n);
  for(const {role,r} of all.slice(0,500)){
    const hooks=replaySeason(PRISMA_ARC,{attemptId:'p',role,experience:'practiced',comparisonAuthorized:false,runs:r.runs.slice(0,i)}).at(-1).worldAfter.hooks.map(h=>h.id);
    assert.equal(r.visited.includes('pe-s10-c1:crisis-bill'),hooks.includes('m10-crisis-cost'));
    assert.equal(r.visited.includes('pe-s10-c1:expansion-bill'),hooks.includes('m10-expansion-budget'));
    assert.equal(r.visited.includes('pe-s10-c1:vendor-bill'),hooks.includes('m10-vendor-contract'));
  }
});

test('season 11: change resistance comes from the controls and reforms the history created',()=>{
  const all=ROLES.flatMap(r=>ARC[r]);
  for(const n of ['control-bypass','reform-pushback','new-change'])assert.ok(all.some(r=>r.visited.includes('pe-s11-c1:'+n)),'never reached '+n);
  for(const r of all){
    const heavy=r.runs.some(run=>run.commands.some(c=>c.choice==='heavy-control'));
    const reform=r.runs.some(run=>run.commands.some(c=>c.choice==='hunt-leaker'||c.choice==='big-reform'));
    assert.equal(r.visited.includes('pe-s11-c1:new-change'),!heavy&&!reform);
    if(heavy)assert.ok(r.visited.includes('pe-s11-c1:control-bypass'));
  }
});

test('season 12: the cast meets you as your year left it; every hook is settled',()=>{
  const all=ROLES.flatMap(r=>ARC[r]);
  for(const n of ['marina-ally','marina-doubt','unfunded'])assert.ok(all.some(r=>r.visited.includes('pe-s12-c1:'+n)),'never reached '+n);
  for(const r of all){
    assert.equal(r.world.hooks.length,0,'pending at year end: '+r.world.hooks.map(h=>h.id));
    assert.ok(r.world.flags.includes('year_reviewed'));
    assert.equal(r.world.completed.length,36);
  }
  // Every hook planted anywhere in the year is consumed by some catalog month.
  const consumed=new Set(MONTHLY_CATALOG.flatMap(m=>m.consumesHooks));
  const planted=new Set(PRISMA_ARC.flatMap(c=>c.nodes.flatMap(n=>n.choices.flatMap(ch=>(ch.carry?.hooks??[]).map(h=>h.id)))).concat(PRISMA_ARC.flatMap(c=>(c.outcomes??[]).flatMap(o=>(o.carry.hooks??[]).map(h=>h.id)))));
  for(const h of planted)assert.ok(consumed.has(h),'hook never consumed: '+h);
});

test('year review compares month 1 with month 12 on the same dilemma',async()=>{
  const r=ARC.employee.find(x=>x.runs[0].commands[0].choice==='back-raul'&&x.runs[34].commands[0].choice==='ask-then-commit');
  assert.ok(r,'need a history that changed its answer to the same dilemma');
  const played=replaySeason(PRISMA_ARC,{attemptId:'y',role:'employee',experience:'practiced',comparisonAuthorized:false,runs:r.runs});
  const review=yearReview(played);
  assert.equal(review.sameDilemma.changed,true);
  assert.ok(review.observations[0].includes('preguntaste antes'));
  assert.equal(review.pendingHooks,0);
  assert.throws(()=>yearReview(played.slice(0,20)),/YEAR_INCOMPLETE/);
  const svc=createSeasonService(PRISMA_ARC,memoryRepository());
  let v=await svc.start({attemptId:'yr',actorId:'u',role:'admin',experience:'senior'});let n=0,year=null;
  while(!v.finishedArc){v=await svc.decide('yr','u',v.revision,cmdFor(v,n++));if(v.year)year=v.year;}
  assert.ok(Array.isArray(year)&&year.length>0);
});

import {EDITORIAL_APPROVALS} from '../lib/prisma-evolution/narrative/editorial-approvals.ts';

test('editorial: every published chapter has a recorded approval of its exact fingerprint',()=>{
  const approved=new Map(EDITORIAL_APPROVALS.flatMap(a=>a.chapters.map(c=>[c.key+'@'+c.version,c.fingerprint])));
  for(const ch of PRISMA_ARC){
    assert.equal(ch.status,'published',ch.key);
    assert.equal(approved.get(ch.key+'@'+ch.contentVersion),chapterFingerprint(ch),'unapproved published content: '+ch.key);
  }
  for(const a of EDITORIAL_APPROVALS)assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(a.date)&&a.approver&&a.scope.includes('No cubre traducciones'));
});

test('exploration returns choice labels for both routes',()=>{
  const r=ARC.employee[0];
  const attempt={attemptId:'l',role:'employee',experience:'practiced',comparisonAuthorized:false,runs:r.runs};
  const x=exploreChapter(PRISMA_ARC,attempt,'pe-s01-c1','team_leader',[cmd('brief','listen-marina',0)]);
  assert.ok(x.original.every(o=>o.label&&o.label!==o.choice));
  assert.ok(x.explored[0].label.startsWith('Reunirte primero con Marina'));
});

import {EN_OVERLAY} from '../lib/prisma-evolution/narrative/translations/en.ts';
import {EN_UNKNOWNS} from '../lib/prisma-evolution/narrative/translations/en-generated.ts';
import {chapterStrings,servedLocale} from '../lib/prisma-evolution/narrative/i18n.ts';

test('locale never changes the variant: an attempt replays identically in Spanish and English',()=>{
  const r=ARC.admin[3];
  const attempt={attemptId:'i',role:'admin',experience:'practiced',comparisonAuthorized:false,runs:r.runs};
  const es=replaySeason(PRISMA_ARC,attempt,undefined,'es-MX'),en=replaySeason(PRISMA_ARC,attempt,undefined,'en');
  assert.deepEqual(en.map(x=>x.compiled.scenario.id),es.map(x=>x.compiled.scenario.id));
  assert.deepEqual(en.at(-1).worldAfter,es.at(-1).worldAfter);
  const c=compileChapter(PRISMA_ARC[0],{role:'admin',experience:'practiced',world:EMPTY_WORLD},'en',chapterStrings('pe-s01-c1','en'));
  assert.ok(c.scenario.nodes[0].title.startsWith('Lumen Logística renews in three weeks'));
  assert.ok(c.scenario.nodes.every(n=>n.choices.every(ch=>!/[áéíóúñ¿]/.test(ch.label)||/Inés|Raúl|Tomás|Logística|Orión|Héctor|Ríos/.test(ch.label))));
});

test('English reflection, semester and year texts are generated in English',()=>{
  const r=ARC.employee.find(x=>x.runs[0].commands.some(c=>c.choice==='back-raul'));
  const played=replaySeason(PRISMA_ARC,{attemptId:'e',role:'employee',experience:'practiced',comparisonAuthorized:false,runs:r.runs},undefined,'en');
  const ref=reflect(PRISMA_ARC,played[0],'en');
  assert.ok(ref.prompts.every(p=>/^(You|An earlier)/.test(p)));
  assert.ok(ref.lessons.every(l=>!/[¿¡]/.test(l)));
  assert.ok(semesterReview(played,9,18,'en').observations.every(o=>!/[áéíóú¿]/.test(o)));
  assert.ok(yearReview(played,'en').observations.length>0);
});

test('English is served because its exact translation was approved',async()=>{
  const {TRANSLATION_APPROVALS}=await import('../lib/prisma-evolution/narrative/editorial-approvals.ts');
  const {contentHash}=await import('../lib/prisma-evolution/narrative/compiler.ts');
  assert.equal(EN_OVERLAY.status,'published');
  const approved=TRANSLATION_APPROVALS.find(a=>a.locale==='en');
  assert.equal(contentHash({chapters:EN_OVERLAY.chapters,unknowns:EN_UNKNOWNS}),approved.fingerprint,'English changed after approval: record a new approval');
  assert.equal(servedLocale('en'),'en');
  assert.equal(servedLocale('es'),'es-MX');
  assert.equal(servedLocale('pt'),'es-MX');
});
