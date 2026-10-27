import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {createEditorialDraft,planEditorialTransition} from '../lib/detroid/scenario-editorial-workflow.ts';

const org='tenant-1';
const author={id:'author-1',organizationId:org,permissions:['edit']};
const reviewer={id:'reviewer-2',organizationId:org,permissions:['review']};
const publisher={id:'publisher-3',organizationId:org,permissions:['publish','archive']};
const outsider={...publisher,organizationId:'different-org'};
const initial=()=>createEditorialDraft(org,FIRST_CHAPTER,author);
const advance=(record,person,command)=>planEditorialTransition(record,person,record.revision,command).snapshot;
const untilReview=()=>{
 let snap=initial();
 snap=advance(snap,author,{type:'validate',scenario:FIRST_CHAPTER});
 snap=advance(snap,author,{type:'submit_review'});
 return snap;
};

test('complete workflow requires separate human review and explicit publishing permission',()=>{
 let state=untilReview();
 assert.equal(state.stage,'in_review');
 assert.throws(()=>advance(state,publisher,{type:'publish'}),/EDITORIAL_APPROVAL_REQUIRED/);
 assert.throws(()=>advance(state,{...author,permissions:['review']},{type:'approve'}),/EDITORIAL_SELF_REVIEW_DENIED/);
 state=advance(state,reviewer,{type:'approve'});
 assert.equal(state.reviewerId,reviewer.id);
 assert.throws(()=>advance(state,reviewer,{type:'approve'}),/EDITORIAL_ALREADY_REVIEWED/);
 assert.throws(()=>advance(state,author,{type:'publish'}),/EDITORIAL_ACCESS_DENIED/);
 state=advance(state,publisher,{type:'publish'});
 assert.equal(state.stage,'published');
 assert.equal(state.publishedContentRevision,state.contentRevision);
 assert.throws(()=>advance(state,author,{type:'edit',nextContentRevision:1}),/EDITORIAL_TRANSITION_DENIED/);
 assert.throws(()=>advance(state,author,{type:'reopen'}),/EDITORIAL_TRANSITION_DENIED/);
 state=advance(state,publisher,{type:'archive'});
 assert.equal(state.stage,'archived');
 assert.equal(state.publishedContentRevision,0);
 assert.throws(()=>advance(state,publisher,{type:'archive'}),/EDITORIAL_TRANSITION_DENIED/);
});

test('request changes requires a newer content revision before resubmission',()=>{
 let state=untilReview();
 state=advance(state,reviewer,{type:'request_changes'});
 assert.equal(state.stage,'draft');
 assert.equal(state.changesRequestedOnRevision,0);
 assert.throws(()=>advance(state,author,{type:'validate',scenario:FIRST_CHAPTER}),/EDITORIAL_REQUIRES_CHANGES/);
 assert.throws(()=>advance(state,author,{type:'edit',nextContentRevision:2}),/EDITORIAL_CONTENT_REVISION_CONFLICT/);
 state=advance(state,author,{type:'edit',nextContentRevision:1});
 state=advance(state,author,{type:'validate',scenario:FIRST_CHAPTER});
 assert.equal(state.validatedContentRevision,1);
 state=advance(state,author,{type:'submit_review'});
 state=advance(state,reviewer,{type:'approve'});
 state=advance(state,publisher,{type:'publish'});
 assert.equal(state.publishedContentRevision,1);
});

test('reopening an approval invalidates the reviewer decision and validation',()=>{
 let state=advance(untilReview(),reviewer,{type:'approve'});
 state=advance(state,author,{type:'reopen'});
 assert.equal(state.stage,'draft');assert.equal(state.reviewerId,null);
 assert.equal(state.validatedContentRevision,null);
 assert.equal(state.reviewedContentRevision,null);
 assert.throws(()=>advance(state,publisher,{type:'publish'}),/EDITORIAL_TRANSITION_DENIED/);
});

test('authorization, organization isolation, and compare-and-swap tokens are enforced by planner',()=>{
 const state=initial();
 assert.throws(()=>planEditorialTransition(state,author,state.revision+1,{type:'edit',nextContentRevision:1}),/EDITORIAL_REVISION_CONFLICT/);
 assert.throws(()=>advance(state,outsider,{type:'edit',nextContentRevision:1}),/EDITORIAL_ACCESS_DENIED/);
 assert.throws(()=>advance(state,reviewer,{type:'edit',nextContentRevision:1}),/EDITORIAL_ACCESS_DENIED/);
 const changed=advance(state,author,{type:'edit',nextContentRevision:1});
 assert.equal(changed.revision,1);assert.equal(state.revision,0);
 assert.throws(()=>planEditorialTransition(changed,author,0,{type:'edit',nextContentRevision:2}),/EDITORIAL_REVISION_CONFLICT/);
});

test('audit blocks unreachable delayed effects before allowing review',()=>{
 const damaged=structuredClone(FIRST_CHAPTER);
 damaged.nodes[0].choices.find(c=>c.id==='promise').later[0].at='findings';
 assert.throws(()=>advance(initial(),author,{type:'validate',scenario:damaged}),/EDITORIAL_PUBLICATION_BLOCKED/);
 const mismatch={...FIRST_CHAPTER,version:FIRST_CHAPTER.version+1};
 assert.throws(()=>advance(initial(),author,{type:'validate',scenario:mismatch}),/EDITORIAL_SCENARIO_MISMATCH/);
});

test('editorial warnings require explicit acknowledgement and never auto-publish',()=>{
 const altered=structuredClone(FIRST_CHAPTER);
 altered.nodes[0].choices[1].later[0].at='commitment';
 altered.nodes[0].choices[1].later[0].at='review';
 altered.nodes[0].choices[1].label=altered.nodes[0].choices[0].label;
 assert.throws(()=>advance(initial(),author,{type:'validate',scenario:altered}),/EDITORIAL_WARNINGS_UNACKNOWLEDGED/);
 const transition=planEditorialTransition(initial(),author,0,{type:'validate',scenario:altered,acknowledgeWarnings:true});
 assert.equal(transition.snapshot.stage,'validated');
 assert.equal(transition.publicationAudit.findings[0].code,'DUPLICATE_CHOICE_LABEL');
 assert.equal(Object.hasOwn(transition,'published'),false);
});

test('versioned releases require the previous immutable source and a real version change',()=>{
 const updated=structuredClone(FIRST_CHAPTER);updated.version=2;updated.nodes[0].title='New first step';
 const v2draft=createEditorialDraft(org,updated,author);
 assert.throws(()=>advance(v2draft,author,{type:'validate',scenario:updated}),/EDITORIAL_PREVIOUS_VERSION_REQUIRED/);
 const success=planEditorialTransition(v2draft,author,0,{type:'validate',scenario:updated,previousPublished:FIRST_CHAPTER});
 assert.equal(success.snapshot.stage,'validated');
 assert.deepEqual(success.previousVersionDiff.nodeIdsWithCopyChanges,['request']);
 assert.throws(()=>advance(v2draft,author,{type:'validate',scenario:{...updated,version:2},previousPublished:{...FIRST_CHAPTER,version:2}}),/EDITORIAL_VERSION_INTEGRITY_FAILED/);
});

test('non-representative state must be rejected rather than being accepted by role flags',()=>{
 let state=untilReview();
 assert.throws(()=>advance({...state,reviewerId:'reviewer-2',reviewedContentRevision:null},publisher,{type:'publish'}),/INVALID_EDITORIAL_SNAPSHOT/);
 assert.throws(()=>advance({...state,contentRevision:1},publisher,{type:'publish'}),/INVALID_EDITORIAL_SNAPSHOT/);
 assert.throws(()=>advance({...state,publishedContentRevision:0},publisher,{type:'publish'}),/INVALID_EDITORIAL_SNAPSHOT/);
});

test('immutable output and deterministic version counters for concurrent persistence',()=>{
 const state=initial();const before=JSON.stringify(state);
 const first=planEditorialTransition(state,author,0,{type:'edit',nextContentRevision:1});
 assert.equal(JSON.stringify(state),before);
 assert.deepEqual(planEditorialTransition(state,author,0,{type:'edit',nextContentRevision:1}),first);
 assert.equal(first.snapshot.revision,1);
 assert.equal(first.expectedRevision,0);
 assert.equal(first.snapshot.contentRevision,1);
});


test('reviewer cannot also be a contributor from an earlier editorial change',()=>{
 const collaborator={id:'editor-4',organizationId:org,permissions:['edit','review']};
 let snap=initial();
 snap=advance(snap,collaborator,{type:'edit',nextContentRevision:1});
 snap=advance(snap,author,{type:'validate',scenario:FIRST_CHAPTER});
 snap=advance(snap,author,{type:'submit_review'});
 assert.deepEqual(snap.contributors,['author-1','editor-4']);
 assert.throws(()=>advance(snap,collaborator,{type:'approve'}),/EDITORIAL_SELF_REVIEW_DENIED/);
 snap=advance(snap,reviewer,{type:'approve'});
 const published=advance(snap,publisher,{type:'publish'});
 assert.deepEqual(published.contributors,snap.contributors);
 published.contributors.push('irrelevant');
 assert.deepEqual(snap.contributors,['author-1','editor-4']);
});
