import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {PRISMA_ARC} from '../lib/prisma-evolution/narrative/arc.ts';
import {POSITION_TREE_KEYS} from '../lib/prisma-evolution/position-trees.ts';
import {positionSeason} from '../lib/prisma-evolution/position-content/registry.ts';
import {POSITION_EDITORIAL_APPROVAL} from '../lib/prisma-evolution/position-content/editorial-approval.ts';
import {
 complementaryPositionCurriculum,complementaryCatalogSummary,
 TRANSVERSAL_CHAPTERS,SPECIALIST_CHAPTERS,COMBINED_POSITION_CHAPTERS,COMBINED_UNIQUE_CHAPTERS,
} from '../lib/prisma-evolution/position-content/complementary-curriculum.ts';
import {complementaryPersonalChronology} from '../lib/prisma-evolution/position-content/complementary-history.ts';
import {replaySeason} from '../lib/prisma-evolution/narrative/season-runtime.ts';
import {createSeasonService,memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';

test('16 professions: 36 transversal + 36 specialist = 72 per role, 612 unique authored chapters',()=>{
 const manifest=complementaryCatalogSummary();
 assert.equal(manifest.positions,16);
 assert.equal(manifest.transversalUnique,36);
 assert.equal(manifest.specialistUnique,576);
 assert.equal(manifest.totalUnique,612);
 assert.equal(manifest.chaptersPerPosition,72);
 assert.equal(manifest.monthlyChapters,6);
 assert.equal(manifest.months,12);
 assert.equal(manifest.productionReleased,false);
 assert.equal(COMBINED_UNIQUE_CHAPTERS,612);
 const all=new Set(PRISMA_ARC.map(ch=>ch.key));
 assert.equal(all.size,TRANSVERSAL_CHAPTERS);
 for(const position of POSITION_TREE_KEYS) {
   const slots=complementaryPositionCurriculum(position);
   const specialist=positionSeason(position);
   assert.equal(slots.length,COMBINED_POSITION_CHAPTERS);
   assert.deepEqual(slots.filter(s=>s.track==='transversal').map(s=>s.chapter),PRISMA_ARC,
     position+': the transversal chapter objects must stay unchanged');
   assert.deepEqual(slots.filter(s=>s.track==='specialist').map(s=>s.chapter),specialist,
     position+': the specialist objects must stay unchanged');
   for(let i=0;i<slots.length;i++) {
     assert.equal(slots[i].sequence,i+1);
     assert.equal(slots[i].month,Math.floor(i/6)+1);
     assert.equal(slots[i].track,i%6<3?'transversal':'specialist');
     assert.equal(slots[i].chapter.key,slots[i].key);
   }
   for(const ch of specialist){ assert.ok(!all.has(ch.key),'collision '+ch.key);all.add(ch.key); }
 }
 assert.equal(all.size,612);
});

test('owner approval locks all 27 specialist content sources; any change requires new explicit approval',()=>{
 const record=POSITION_EDITORIAL_APPROVAL;
 assert.equal(record.editorialApproved,true);
 assert.equal(record.productionReleased,false);
 assert.equal(record.authenticatedE2eCertified,false);
 assert.equal(record.approvedSources.length,27);
 for(const entry of record.approvedSources) {
   const buffer=readFileSync(entry.path);
   const hash=createHash('sha1')
     .update(Buffer.from('blob '+buffer.length+'\u0000'))
     .update(buffer).digest('hex');
   assert.equal(hash,entry.gitBlob,entry.path);
 }
});

test('empty owner history reveals no future chapter titles nor fabricated cross-track links',()=>{
 const view=complementaryPersonalChronology('developer',[],[]);
 assert.equal(view.chaptersCompleted,0);
 assert.equal(view.completionPercent,0);
 assert.equal(view.months.length,12);
 assert.ok(view.months.every(m=>m.chaptersTotal===6&&m.chaptersCompleted===0));
 assert.equal(view.causalConnections,0);
 assert.equal(view.graph.crossTrackCausalEdges,0);
 const data=JSON.stringify(view);
 for(const chapter of [...PRISMA_ARC,...positionSeason('developer')]){
   assert.equal(data.includes(chapter.title['es-MX']),false,'spoiler:'+chapter.key);
 }
 assert.throws(()=>complementaryPersonalChronology('developer',[{
   chapter:{key:'invalid-chapter',seasonId:'bad',contentVersion:1},state:{finished:true}
 }],[]),/INVALID_TRANSVERSAL_HISTORY/);
});

async function play(arc,id,count=36) {
 const repo=memoryRepository();
 const service=createSeasonService(arc,repo);
 let v=await service.start({attemptId:id,actorId:'owner',role:'employee',experience:'practiced'});
 let actions=0;
 while(!v.finishedArc && v.chapter.order <= count && actions<300){
   assert.ok(v.node.choices.length,'choices should be reachable');
   const c=v.node.choices[0];
   v=await service.decide(id,'owner',v.revision,{
     requestId:'decision'+actions++,node:v.node.node,choice:c.id,
     reason:'Analizo los riesgos de este caso antes de decidir.',
     confidence:70,assistance:'independent',
   });
 }
 assert.ok(actions<300,'terminates');
 const saved=await repo.load(id);
 return {saved,view:v,replayed:replaySeason(arc,saved)};
}

test('complementary progress reuses replayed commands without altering legacy or specialist history',async()=>{
 const position='account_manager';
 const roleArc=positionSeason(position).map(ch=>({...ch,status:'approved'}));
 const shared=await play(PRISMA_ARC,'legacy-unchanged');
 const specific=await play(roleArc,'specialist-unchanged');
 const oldJson=JSON.stringify(shared.saved),newJson=JSON.stringify(specific.saved);
 const view=complementaryPersonalChronology(position,shared.replayed,specific.replayed);
 assert.equal(view.chaptersCompleted,72);
 assert.equal(view.chaptersTotal,72);
 assert.equal(view.completionPercent,100);
 assert.equal(view.finishedProgram,true);
 assert.equal(view.transversal.chaptersCompleted,36);
 assert.equal(view.specialist.chaptersCompleted,36);
 assert.ok(view.months.every(m=>m.monthCompleted&&m.chaptersCompleted===6));
 assert.ok(view.decisions>72);
 assert.equal(view.graph.crossTrackCausalEdges,0);
 assert.equal(view.graph.months.length,12);
 assert.ok(view.graph.months.every(m=>m.stages.length===6));
 assert.ok(view.graph.nodes.every(n=>n.id.startsWith(n.track+':')));
 assert.ok(view.graph.pendingByMonth.every(m=>Number.isInteger(m.month)&&m.count>=0));
 assert.ok(view.graph.edges.every(e=>
   e.from.startsWith(e.track+':')&&e.to.startsWith(e.track+':')));
 assert.equal(JSON.stringify(shared.saved),oldJson);
 assert.equal(JSON.stringify(specific.saved),newJson);
 assert.equal(view.notJobPerformance,true);
 assert.equal(view.notCompetencyEvidence,true);
});

test('partial completed chapters count once even when an attempted chapter is still in progress',async()=>{
 const position='customer_success';
 const roleArc=positionSeason(position).map(ch=>({...ch,status:'approved'}));
 const shared=await play(PRISMA_ARC,'legacy-partial',3);
 const specific=await play(roleArc,'specialist-partial',2);
 const view=complementaryPersonalChronology(position,shared.replayed,specific.replayed);
 assert.equal(view.transversal.chaptersCompleted,3);
 assert.equal(view.specialist.chaptersCompleted,2);
 assert.equal(view.chaptersCompleted,5);
 assert.equal(view.completionPercent,Math.round(500/72));
 assert.equal(view.months[0].chaptersCompleted,5);
 assert.equal(view.months[0].transversalChapters.length,3);
 assert.equal(view.months[0].specialistChapters.length,2);
 assert.ok(view.months.slice(1).every(m=>m.chaptersCompleted===0));
 assert.equal(view.finishedProgram,false);
});
