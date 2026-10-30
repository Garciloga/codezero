import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeasonService,memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {PRISMA_ARC} from '../lib/prisma-evolution/narrative/arc.ts';
import {versionResolver} from '../lib/prisma-evolution/narrative/history.ts';
import {projectSharedIndividualSeasonMap} from '../lib/detroid/team-decision-map.ts';

test('one individual replay reveals only chosen scenes, eligible silhouettes, logical months, no reasons or future content',async()=>{
 const repo=memoryRepository(),service=createSeasonService(PRISMA_ARC,repo,'es-MX',versionResolver());
 const actor='owner_example',attempt='recorded-s01';
 let view=await service.start({attemptId:attempt,actorId:actor,role:'employee',experience:'practiced'});
 let decisions=0;
 for(let i=0;i<25&&!view.finishedArc;i++){
   if(view.node.finished)break;
   assert.ok(view.node.choices.length>0,'next decision remains playable');
   view=await service.decide(attempt,actor,view.revision,{
     requestId:'real_'+i,node:view.node.node,choice:view.node.choices[0].id,
     reason:'SENSITIVE_REASON_'+i+'_never_return_this',
     confidence:35,assistance:'independent',
   });
   decisions++;
   if(view.chapter.order>=5)break;
 }
 const row=await repo.load(attempt);
 assert.ok(row);
 const safe=projectSharedIndividualSeasonMap(row,'Persona autorizada',PRISMA_ARC,versionResolver());
 assert.equal(safe.source,'authorized_individual_season_map_v1');
 assert.equal(safe.decisions,decisions);
 assert.ok(safe.months.every(month=>/^M\\d{2}$/.test(month)));
 assert.equal(safe.realNodes.length,decisions);
 assert.ok(safe.realEdges.every(edge=>new Set(safe.realNodes.map(n=>n.id)).has(edge.from)));
 assert.ok(safe.silhouettes.every(node=>!('title' in node)&&!('choice' in node)));
 const serialized=JSON.stringify(safe);
 assert.doesNotMatch(serialized,/SENSITIVE_REASON_|confidence|assistance|requestId|comparisonAuthorized|minimumMetrics|worldBefore|worldAfter|pendingByMonth/);
 // The rest of the published 36-chapter catalog must stay absent until played.
 assert.ok(safe.months.length<12);
 assert.ok(!serialized.includes(PRISMA_ARC[35].title['es-MX']));
});

test('invalid or blank member labels are refused, no inferred identity',async()=>{
 const repo=memoryRepository();
 const service=createSeasonService(PRISMA_ARC,repo,'es-MX',versionResolver());
 await service.start({attemptId:'test-person',actorId:'owner',role:'employee',experience:'new'});
 const row=await repo.load('test-person');
 assert.ok(row);
 assert.throws(()=>projectSharedIndividualSeasonMap(row,'',PRISMA_ARC,versionResolver()),/INVALID_TEAM_MAP_INPUT/);
});

test('season consent differs from personal comparisonAuthorization',async()=>{
 const repo=memoryRepository();
 const service=createSeasonService(PRISMA_ARC,repo,'es-MX',versionResolver());
 await service.start({attemptId:'test-private',actorId:'owner',role:'employee',experience:'new',comparisonAuthorized:true});
 const row=await repo.load('test-private');
 assert.equal(row?.comparisonAuthorized,true);
 // Comparing one's own attempts does NOT imply granting employer access.
 const safe=projectSharedIndividualSeasonMap(row,'Example',PRISMA_ARC,versionResolver());
 assert.equal(safe.decisions,0);
 assert.equal(safe.source,'authorized_individual_season_map_v1');
});
