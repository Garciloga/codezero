import test from 'node:test';
import assert from 'node:assert/strict';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {FIRST_CHAPTER_EVIDENCE_MAPPING as MAPPING} from '../lib/detroid/evidence-mapping.ts';
import {proposeDecisionEvidence,validateEvidenceMapping} from '../lib/detroid/evidence-candidates.ts';
import {replay} from '../lib/detroid/engine.ts';
import {summarizeCompetency} from '../lib/competency-matrix.ts';
const commands=[['request','promise'],['commitment','check'],['review','recover']].map(([node,choice],i)=>({requestId:'r'+i,node,choice,reason:'Explico los datos, riesgos y comprobación.',confidence:70,assistance:'independent'}));
const attempt=(patch={})=>({id:'a1',ownerId:'u',organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Empresa ficticia',revision:3,commands:structuredClone(commands),...patch});
function fixture(){
 const rows=new Map([['a1',attempt()]]),actor={id:'u',active:true};let permitted=true,writes=0;
 const deps={repository:{async read(id){return structuredClone(rows.get(id)??null);},async insert(){writes++;return false;},async compareAndSwap(){writes++;return false;}},
  access:async(a,row)=>({read:permitted&&a.id===row.ownerId,decide:permitted&&a.id===row.ownerId,configure:false}),
  scenario:async()=>structuredClone(FIRST_CHAPTER),evidenceMapping:async()=>structuredClone(MAPPING),allowExploration:async()=>true};
 return {rows,actor,deps,service:attemptService(deps),writes:()=>writes,revoke:()=>{permitted=false;}};
}
test('finished attempt produces pending candidates with committed event provenance and no scores',()=>{
 const result=proposeDecisionEvidence(attempt(),FIRST_CHAPTER,MAPPING);
 assert.equal(result.revision,3);assert.equal(result.requiresReview,true);assert.equal(result.grantsValidatedCompetency,false);
 assert.equal(result.candidates.length,6);
 for(const c of result.candidates){
  assert.equal(c.reviewState,'pending_human_review');assert.equal(c.observedAt,null);assert.equal(c.validatedLevel,null);assert.equal(c.provisionalLevel,null);
  assert.equal(c.scenarioVersion,1);assert.equal(c.rubricVersion,MAPPING.rubricVersion);assert.equal(c.subjectUserId,'u');
  assert.ok(commands.some(e=>e.requestId===c.sourceEventId&&e.node===c.causalNodeRef));
  for(const key of ['reason','confidence','metrics','score','competency_scores','choice','next','delta'])assert.equal(Object.hasOwn(c,key),false);
 }
});
test('replay idempotency keeps source keys unique and retry results identical',()=>{
 const a=attempt(),one=proposeDecisionEvidence(a,FIRST_CHAPTER,MAPPING);
 a.commands.push(structuredClone(a.commands.at(-1)));
 assert.deepEqual(proposeDecisionEvidence(a,FIRST_CHAPTER,MAPPING),one);
 assert.equal(new Set(one.candidates.map(c=>c.candidateKey)).size,one.candidates.length);
});
test('rename and repeated attempts preserve case-family diversity without source collisions',()=>{
 const base=proposeDecisionEvidence(attempt(),FIRST_CHAPTER,MAPPING);
 const rename=proposeDecisionEvidence(attempt({company:'Otro nombre',revision:4}),FIRST_CHAPTER,MAPPING);
 assert.deepEqual(rename.candidates,base.candidates);
 const retry=proposeDecisionEvidence(attempt({id:'a2'}),FIRST_CHAPTER,MAPPING);
 assert.equal(retry.candidates[0].independentKey,base.candidates[0].independentKey);
 assert.notEqual(retry.candidates[0].candidateKey,base.candidates[0].candidateKey);
});
test('subjects and contexts cannot collide in source or independent keys',()=>{
 const original=proposeDecisionEvidence(attempt(),FIRST_CHAPTER,MAPPING).candidates[0];
 for(const patch of [{ownerId:'other'},{organizationId:'org-a'},{organizationId:'org-b'}]){
  const c=proposeDecisionEvidence(attempt(patch),FIRST_CHAPTER,MAPPING).candidates[0];
  assert.notEqual(c.candidateKey,original.candidateKey);assert.notEqual(c.independentKey,original.independentKey);
 }
});
test('new rubric version changes natural source key without manufacturing a new independent case',()=>{
 const old=proposeDecisionEvidence(attempt(),FIRST_CHAPTER,MAPPING).candidates[0];
 const next=proposeDecisionEvidence(attempt(),FIRST_CHAPTER,{...MAPPING,rubricVersion:'observations-v2'}).candidates[0];
 assert.notEqual(old.candidateKey,next.candidateKey);assert.equal(old.independentKey,next.independentKey);
});
test('incomplete and mismatched scenario sources are rejected',()=>{
 assert.throws(()=>proposeDecisionEvidence(attempt({commands:commands.slice(0,1)}),FIRST_CHAPTER,MAPPING),/ATTEMPT_NOT_FINISHED/);
 for(const patch of [{scenarioId:'other'},{scenarioVersion:2},{ownerId:''},{organizationId:''}])assert.throws(()=>proposeDecisionEvidence(attempt(patch),FIRST_CHAPTER,MAPPING),/INVALID_EVIDENCE_SOURCE/);
});
test('unknown competencies, duplicate nodes and incomplete mappings fail closed',()=>{
 const variants=[{...MAPPING,scenarioVersion:2},{...MAPPING,links:MAPPING.links.slice(1)},
  {...MAPPING,links:MAPPING.links.map((l,i)=>i?l:{...l,competencies:['constructor']})},
  {...MAPPING,links:MAPPING.links.map((l,i)=>i?l:{...l,competencies:['diagnosis','diagnosis']})},
  {...MAPPING,links:MAPPING.links.map((l,i)=>i?l:{...l,nodeId:'findings'})}];
 for(const mapping of variants)assert.throws(()=>proposeDecisionEvidence(attempt(),FIRST_CHAPTER,mapping),/INVALID_EVIDENCE_MAPPING/);
});
test('all playable routes produce only visited causal nodes and inherit declared assistance',()=>{
 let paths=0;
 function walk(history){
  const state=replay(FIRST_CHAPTER,history);
  if(state.finished){
   paths++;const a=attempt({commands:history,revision:history.length}),r=proposeDecisionEvidence(a,FIRST_CHAPTER,MAPPING);
   assert.deepEqual([...new Set(r.candidates.map(c=>c.causalNodeRef))],state.events.map(e=>e.node));
   for(const c of r.candidates)assert.equal(c.assistance,history[c.eventSequence-1].assistance);
   return;
  }
  const scene=FIRST_CHAPTER.nodes.find(n=>n.id===state.node);
  for(const option of scene.choices)walk([...history,{...commands[0],requestId:'path'+history.length,node:scene.id,choice:option.id,assistance:history.length%2?'guided':'independent'}]);
 }
 validateEvidenceMapping(FIRST_CHAPTER,MAPPING);walk([]);assert.ok(paths>=10);
});
test('service loads trusted mapping, rejects stale revision and checks current access',async()=>{
 const f=fixture();const r=await f.service.evidenceCandidates(f.actor,'a1',3);assert.equal(r.candidates.length,6);
 await assert.rejects(()=>f.service.evidenceCandidates(f.actor,'a1',2),/REVISION_CONFLICT/);
 await assert.rejects(()=>f.service.evidenceCandidates({id:'other',active:true},'a1',3),/NOT_FOUND/);
 await assert.rejects(()=>f.service.evidenceCandidates({...f.actor,active:false},'a1',3),/FORBIDDEN/);
 f.revoke();await assert.rejects(()=>f.service.evidenceCandidates(f.actor,'a1',3),/NOT_FOUND/);assert.equal(f.writes(),0);
});
test('service defaults to deny without editorial mapping',async()=>{
 const f=fixture();delete f.deps.evidenceMapping;
 await assert.rejects(()=>f.service.evidenceCandidates(f.actor,'a1',3),/EVIDENCE_MAPPING_UNAVAILABLE/);
});
test('temporary exploration never modifies proposals or persisted evaluated attempt',async()=>{
 const f=fixture(),before=structuredClone(f.rows.get('a1'));
 const proposed=await f.service.evidenceCandidates(f.actor,'a1',3);
 await f.service.explore(f.actor,'a1',{forkSequence:1,commands:[{...commands[0],requestId:'alternate',choice:'investigate'}]});
 assert.deepEqual(await f.service.evidenceCandidates(f.actor,'a1',3),proposed);
 assert.deepEqual(f.rows.get('a1'),before);assert.equal(f.writes(),0);
});
test('existing academic diversity logic cannot count repeated same-family observations as independent cases',()=>{
 // Hypothetical reviewed records only to verify key compatibility; no writer
 // or human review workflow is implemented by this fixture.
 const records=[];
 for(let i=0;i<4;i++){
  const c=proposeDecisionEvidence(attempt({id:'a'+i}),FIRST_CHAPTER,MAPPING).candidates.find(c=>c.competencyKey==='planning');
  records.push({id:'review'+i,user_id:c.subjectUserId,organization_id:c.organizationId,activity_key:'reviewed-case',independent_key:c.independentKey,kind:'deliverable',competency_scores:{planning:3},assistance:'independent',review_source:'manager',observed_at:'2026-10-26T12:00:00Z',critical_errors:[]});
 }
 const summary=summarizeCompetency(records,'planning',new Date('2026-10-26T13:00:00Z'));
 assert.equal(summary.count,1);assert.equal(summary.level,0);
});
