import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {createEditorialDraft,planEditorialTransition} from '../lib/detroid/scenario-editorial-workflow.ts';
import {scenarioContentDigest,createScenarioContentSeal,createScenarioReviewSeal,checkScenarioPublicationGate} from '../lib/detroid/scenario-publication-seal.ts';

const org='corp-1';
const author={id:'author-1',organizationId:org,permissions:['edit']};
const reviewer={id:'reviewer-2',organizationId:org,permissions:['review']};
const publisher={id:'publisher-3',organizationId:org,permissions:['publish']};
const next=(snapshot,actor,command)=>planEditorialTransition(snapshot,actor,snapshot.revision,command).snapshot;
const scenarios=()=>structuredClone(FIRST_CHAPTER);
function validated(scenario=FIRST_CHAPTER){
 const draft=createEditorialDraft(org,scenario,author);
 return next(draft,author,{type:'validate',scenario});
}
async function approved(scenario=FIRST_CHAPTER){
 const validatedSnapshot=validated(scenario);
 const seal=await createScenarioContentSeal(validatedSnapshot,scenario);
 const submitted=next(validatedSnapshot,author,{type:'submit_review'});
 const approvedSnapshot=next(submitted,reviewer,{type:'approve'});
 const review=await createScenarioReviewSeal(approvedSnapshot,scenario,seal);
 return {scenario,seal,review,approvedSnapshot};
}

test('content digest is deterministic, domain-separated and independent of JSON object key ordering',async()=>{
 const a=scenarios();
 const b=scenarios();
 b.initial={risk:20,budget:100,capacity:60,trust:50};
 b.nodes[0].choices[0].delta={...b.nodes[0].choices[0].delta};
 const digest=await scenarioContentDigest(a);
 assert.match(digest,/^[0-9a-f]{64}$/);
 assert.equal(await scenarioContentDigest(b),digest);
 assert.notEqual(await scenarioContentDigest({...a,version:2}),digest);
 b.nodes[0].title+=' Texto actualizado';
 assert.notEqual(await scenarioContentDigest(b),digest);
});

test('creates content seal only after validation and for the exact scenario identity/revision',async()=>{
 const scenario=scenarios(),draft=createEditorialDraft(org,scenario,author);
 await assert.rejects(createScenarioContentSeal(draft,scenario),/SCENARIO_SEAL_INVALID_STATE/);
 const verified=next(draft,author,{type:'validate',scenario});
 const seal=await createScenarioContentSeal(verified,scenario);
 assert.deepEqual({id:seal.scenarioId,version:seal.scenarioVersion,revision:seal.contentRevision,org:seal.organizationId},
  {id:scenario.id,version:scenario.version,revision:0,org});
 await assert.rejects(createScenarioContentSeal({...verified,scenarioId:'different'},scenario),/SCENARIO_SEAL_INVALID_STATE/);
});

test('human review seal and final gate preserve the same exact content, revision, and independent reviewer',async()=>{
 const {scenario,seal,review,approvedSnapshot}=await approved();
 const check=await checkScenarioPublicationGate(approvedSnapshot,scenario,seal,review);
 assert.deepEqual({org:check.organizationId,digest:check.digest,expected:check.expectedEditorialRevision,reviewer:check.reviewerId},
  {org,digest:seal.digest,expected:approvedSnapshot.revision,reviewer:'reviewer-2'});
 assert.equal(check.authorizesPublication,false);
 assert.equal(check.requiresAtomicWrite,true);
 assert.ok(!JSON.stringify(check).includes('El cliente pide'));
 const published=next(approvedSnapshot,publisher,{type:'publish'});
 assert.equal(published.stage,'published');
 await assert.rejects(checkScenarioPublicationGate(published,scenario,seal,review),/SCENARIO_REVIEW_SEAL_MISMATCH/);
});

test('content changed after validation is detected even when editor fails to bump contentRevision',async()=>{
 const {scenario,seal,approvedSnapshot,review}=await approved(scenarios());
 scenario.nodes[1].title='Changed invisibly without contentRevision';
 await assert.rejects(checkScenarioPublicationGate(approvedSnapshot,scenario,seal,review),/SCENARIO_CONTENT_CHANGED/);
 await assert.rejects(createScenarioReviewSeal(approvedSnapshot,scenario,seal),/SCENARIO_CONTENT_CHANGED/);
});

test('approval seals cannot be replayed across tenants, identities or revisions',async()=>{
 const {scenario,seal,review,approvedSnapshot}=await approved();
 const cases=[
  [{...approvedSnapshot,organizationId:'corp-2'},/SCENARIO_SEAL_MISMATCH/],
  [{...approvedSnapshot,scenarioId:'different'},/SCENARIO_SEAL_MISMATCH/],
  [{...approvedSnapshot,revision:approvedSnapshot.revision+1},/SCENARIO_REVIEW_SEAL_MISMATCH/],
  [{...approvedSnapshot,reviewerId:'reviewer-3'},/SCENARIO_REVIEW_SEAL_MISMATCH/],
  [{...approvedSnapshot,contentRevision:1,reviewedContentRevision:1,validatedContentRevision:1},/SCENARIO_SEAL_MISMATCH/],
 ];
 for(const [snapshot,code] of cases)
  await assert.rejects(checkScenarioPublicationGate(snapshot,scenario,seal,review),code);
 await assert.rejects(checkScenarioPublicationGate(approvedSnapshot,scenario,{...seal,digest:'bad'},review),/SCENARIO_REVIEW_SEAL_MISMATCH/);
 await assert.rejects(checkScenarioPublicationGate(approvedSnapshot,scenario,seal,{...review,reviewerId:'author-1'}),/SCENARIO_REVIEW_SEAL_MISMATCH/);
});

test('cannot seal an unreviewed case or approve when reviewer contributed',async()=>{
 const scenario=scenarios(),record=validated(scenario);
 const seal=await createScenarioContentSeal(record,scenario);
 await assert.rejects(createScenarioReviewSeal(record,scenario,seal),/SCENARIO_APPROVAL_REQUIRED/);
 const submitted=next(record,author,{type:'submit_review'});
 await assert.rejects(createScenarioReviewSeal(submitted,scenario,seal),/SCENARIO_APPROVAL_REQUIRED/);
 const approvedSnapshot=next(submitted,reviewer,{type:'approve'});
 await assert.rejects(createScenarioReviewSeal({...approvedSnapshot,contributors:['author-1','reviewer-2']},scenario,seal),/SCENARIO_APPROVAL_REQUIRED/);
});

test('unsupported JSON extensions, sparse arrays and accessor fields fail closed',async()=>{
 const a=scenarios(); a.editorVersion=undefined;
 await assert.rejects(scenarioContentDigest(a),/NON_JSON_SCENARIO_VALUE/);
 const b=scenarios(); b.editorVersion=()=>42;
 await assert.rejects(scenarioContentDigest(b),/NON_JSON_SCENARIO_VALUE/);
 const c=scenarios();Object.defineProperty(c,'danger',{enumerable:true,get(){throw Error('must not run');}});
 await assert.rejects(scenarioContentDigest(c),/NON_JSON_SCENARIO_VALUE/);
 const d=scenarios(); d.nodes=[...d.nodes];delete d.nodes[2];
 await assert.rejects(scenarioContentDigest(d)); // existing engine rejects malformed sparse node arrays
 const e=scenarios(); e.metadata={};e.metadata.circular=e.metadata;
 await assert.rejects(scenarioContentDigest(e),/NON_JSON_SCENARIO_VALUE/);
});

test('a re-opened approval cannot pass the publication gate, even with the old content seal',async()=>{
 const {scenario,seal,review,approvedSnapshot}=await approved();
 const reopened=next(approvedSnapshot,author,{type:'reopen'});
 await assert.rejects(checkScenarioPublicationGate(reopened,scenario,seal,review),/SCENARIO_REVIEW_SEAL_MISMATCH/);
});

test('sealed validation is read-only and does not create evidence, records or certificates',async()=>{
 const scenario=scenarios(),before=JSON.stringify(scenario);
 const {seal,review,approvedSnapshot}=await approved(scenario);
 const first=await checkScenarioPublicationGate(approvedSnapshot,scenario,seal,review);
 const second=await checkScenarioPublicationGate(approvedSnapshot,scenario,seal,review);
 assert.deepEqual(first,second);assert.equal(JSON.stringify(scenario),before);
 for(const word of ['certificate','competencyLevel','jobFit','employee','score','permissionGranted'])
  assert.ok(!Object.hasOwn(first,word));
});
