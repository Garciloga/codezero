import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {comparisonPresentationService} from '../lib/detroid/comparison-presentation-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {canonicalCompetencyView} from '../lib/detroid/competency-view.ts';
const {readPrismaExperience}=loadTs('lib/detroid/experience-reader.ts');
async function fixture(){
 const rows=new Map(),actor={id:'owner',active:true};
 const repository={async read(id){return structuredClone(rows.get(id)??null)},async insert(a){rows.set(a.id,structuredClone(a));return true},async compareAndSet(id,revision,next){if(rows.get(id)?.revision!==revision)return false;rows.set(id,structuredClone(next));return true}};
 const access=async(a,row)=>({read:a.active&&a.id===row.ownerId&&row.organizationId===null,decide:a.id===row.ownerId,configure:a.id===row.ownerId});
 const deps={repository,access,scenario:async()=>FIRST_CHAPTER,allowSavedComparison:async()=>true};
 const service=attemptService(deps);
 // Persisted finished histories; the service still rebuilds them through the engine.
 for(const id of ['left','right'])rows.set(id,{id,revision:3,ownerId:'owner',organizationId:null,company:'Horizonte',scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,commands:[['request','promise'],['commitment','check'],['review',id==='left'?'recover':'maintain']].map(([node,choice])=>({node,choice,requestId:id+'_'+node,reason:'PRIVATE_OWNER_REASON '+node,confidence:70,assistance:'independent'}))});
 return {actor,rows,service,comparison:comparisonPresentationService(deps),readCompetencies:async()=>canonicalCompetencyView([],{userId:'owner',organizationId:null},null),revalidate:async()=>true};
}
const input={attemptId:'left',compareId:'right',locale:'es'};
test('persisted engine → private comparison → canonical competency snapshot retains review, never awards',async()=>{
 const f=await fixture(),out=await readPrismaExperience(f,input);
 assert.equal(out.views.experience.kind,'ready');assert.equal(out.views.comparison.kind,'ready');
 assert.equal(out.views.comparison.comparison.grantsIndependentEvidence,false);
 assert.ok(!JSON.stringify(out.views.comparison).includes('PRIVATE_OWNER_REASON'));
 assert.ok(out.views.competencies.snapshot.competencies.every(c=>c.validatedLevel===null));
 assert.equal(out.lease.scope.comparisonPair.left.revision,3);
});
test('foreign and organizational comparison records cannot leave a partial personal view',async()=>{
 for(const patch of [{ownerId:'other'},{organizationId:'another-company'}]){
  const f=await fixture();Object.assign(f.rows.get('right'),patch);
  await assert.rejects(readPrismaExperience(f,input),/NOT_FOUND/);
 }
});
test('revoked session after protected reads clears the entire result',async()=>{
 const f=await fixture();f.revalidate=async()=>false;await assert.rejects(readPrismaExperience(f,input),/FORBIDDEN/);
});
test('incomplete comparison is unavailable while an authorized own journey remains usable',async()=>{
 const f=await fixture();f.rows.get('right').commands.pop();
 const out=await readPrismaExperience(f,input);assert.equal(out.views.comparison.kind,'unavailable');
});
test('revision change during competency loading rejects the complete view',async()=>{
 const f=await fixture();f.readCompetencies=async()=>{f.rows.get('left').revision++;return null;};
 await assert.rejects(readPrismaExperience(f,{...input,compareId:undefined}),/REVISION_CONFLICT/);
});
test('academic reader failure is an error, never a fabricated zero competency snapshot',async()=>{
 const f=await fixture();f.readCompetencies=async()=>{throw Error('RPC_UNAVAILABLE')};
 const out=await readPrismaExperience(f,input);assert.equal(out.views.competencies.kind,'error');
});

test('comparison localizes reached text without adding unvisited narrative or reasons',async()=>{
 const f=await fixture(),out=await readPrismaExperience(f,{...input,locale:'en'});
 assert.match(out.views.comparison.comparison.nodes[0].title,/customer/);
 assert.ok(!JSON.stringify(out.views.comparison).includes('PRIVATE_OWNER_REASON'));
 assert.equal(out.views.comparison.comparison.nodes.some(row=>row.node==='findings'),false);
});
