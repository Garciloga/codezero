import test from 'node:test';
import assert from 'node:assert/strict';
import {recommendLearningActivities} from '../lib/detroid/learning-recommendations.ts';

const AT='2026-10-26T20:00:00.000Z',NOW=new Date(AT);
const scope={subjectUserId:'alice',organizationId:'org-1',canRecommend:true};
const rows=[
 ['communication','incomplete'],['diagnosis','sufficient'],['planning','no_evidence'],
 ['data','pending_review'],['technical','sufficient'],
 ...['prioritization','documentation','deescalation','negotiation','collaboration'].map(key=>[key,'no_evidence']),
].map(([key,state])=>({
 key, state, validatedLevel:state==='sufficient'?3:null,
 independentCaseCount:state==='sufficient'?3:0,
 requiredLevel:state==='sufficient'?(key==='diagnosis'?4:3):null,
 belowTargetOnReviewedEvidence:key==='diagnosis'?true:key==='technical'?false:null,
 sourceRefs:key==='diagnosis'?['review-1','review-2','review-3']
   :key==='technical'?['technical-1','technical-2','technical-3']
   :key==='communication'?['communication-1']:[],
}));
const coverage={contractVersion:1,context:{kind:'organization',id:'org-1'},readAt:AT,
 competencies:rows,canonicalProfileVersion:1};
function item(id,patch={}){
 return {id,source:'role_training',kind:'practice',version:1,title:id,
  competencies:['diagnosis'],prerequisiteIds:[],publication:'published',
  featureEnabled:true,availableFrom:null,availableUntil:null,
  access:{subjectUserId:'alice',organizationId:'org-1',canView:true,canStart:true,
   enrollment:'not_required',entitlementActive:true},...patch};
}
function fixture(patch={}){
 return {scope,coverage,catalog:{subjectUserId:'alice',organizationId:'org-1',
   revision:'catalog-v1',checkedAt:AT,complete:true,items:[item('practice-a')],
   completedItemIds:[]},goals:[],now:NOW,...patch};
}
function recommend(patch){return recommendLearningActivities(fixture(patch));}

test('D: only a current, published, permitted and startable catalog item is suggested',()=>{
 const result=recommend();
 assert.deepEqual(result.map(r=>r.activityId),['practice-a']);
 assert.equal(result[0].reasonCodes[0],'reviewed_gap');
 assert.equal(result[0].explanation.documentedGap,true);
 assert.deepEqual(result[0].evidenceRefs,['review-1','review-2','review-3']);
 assert.equal(result[0].provenance.catalogRevision,'catalog-v1');
 assert.equal(result[0].assignsActivity,false);
 assert.equal(result[0].enrollsUser,false);
 assert.equal(result[0].awardsCompetency,false);
 assert.equal(result[0].requiresUserAction,true);
});
test('D: unpublished, archived, flag-off or no-entitlement activities are hidden',()=>{
 for(const patch of [
  {publication:'draft'},{publication:'archived'},{featureEnabled:false},
  {access:{...item('x').access,entitlementActive:false}},
  {access:{...item('x').access,canView:false}},
  {access:{...item('x').access,canStart:false}},
  {access:{...item('x').access,enrollment:'denied'}},
 ]){
  const catalog={...fixture().catalog,items:[item('x',patch)]};
  assert.deepEqual(recommend({catalog}),[]);
 }
});
test('D: type-specific enrollment eligibility is mandatory',()=>{
 const x=item('course-1',{source:'published_course',kind:'course',
   access:{...item('x').access,enrollment:'not_required'}});
 assert.deepEqual(recommend({catalog:{...fixture().catalog,items:[x]}}),[]);
 const eligible={...x,access:{...x.access,enrollment:'eligible'}};
 assert.deepEqual(recommend({catalog:{...fixture().catalog,items:[eligible]}}).map(r=>r.activityId),['course-1']);
});
test('D: future, expired and completed activities are not recommended',()=>{
 for(const x of [{availableFrom:'2026-11-01T00:00:00.000Z'},
  {availableUntil:'2026-10-26T19:59:59.000Z'}]){
  assert.deepEqual(recommend({catalog:{...fixture().catalog,items:[item('x',x)]}}),[]);
 }
 assert.deepEqual(recommend({catalog:{...fixture().catalog,completedItemIds:['practice-a']}}),[]);
});
test('D: known prerequisites are required; missing or denied prerequisites cannot be bypassed',()=>{
 const activity=item('advanced',{prerequisiteIds:['introduction']});
 const base=fixture().catalog;
 assert.deepEqual(recommend({catalog:{...base,items:[activity],completedItemIds:['introduction']}}),[]);
 const unlocked={...base,items:[item('introduction',{publication:'archived'}),activity],
  completedItemIds:['introduction']};
 assert.deepEqual(recommend({catalog:unlocked}).map(r=>r.activityId),['advanced']);
 assert.deepEqual(recommend({catalog:{...unlocked,completedItemIds:[]}}),[]);
});
test('D: revoked scope, foreign catalog or cross-tenant items never yield results',()=>{
 assert.throws(()=>recommend({scope:{...scope,canRecommend:false}}),/FORBIDDEN/);
 assert.throws(()=>recommend({catalog:{...fixture().catalog,subjectUserId:'bob'}}),/CATALOG_UNAVAILABLE/);
 assert.throws(()=>recommend({catalog:{...fixture().catalog,items:[
  item('x',{access:{...item('x').access,organizationId:'org-2'}})]}}),/INVALID_CATALOG_SNAPSHOT/);
 assert.throws(()=>recommend({coverage:{...coverage,context:{kind:'organization',id:'org-2'}}}),/COVERAGE_UNAVAILABLE/);
});
test('D: incomplete snapshots, expired authorization and invalid clock fail closed',()=>{
 assert.throws(()=>recommend({catalog:{...fixture().catalog,complete:false}}),/CATALOG_UNAVAILABLE/);
 assert.throws(()=>recommend({catalog:{...fixture().catalog,checkedAt:'2026-10-26T19:57:59.000Z'}}),/CATALOG_UNAVAILABLE/);
 assert.throws(()=>recommend({coverage:{...coverage,readAt:'2026-10-26T19:57:59.000Z'}}),/COVERAGE_UNAVAILABLE/);
 assert.throws(()=>recommend({now:new Date('invalid')}),/INVALID_RECOMMENDATION_REQUEST/);
});
test('D: no evidence prompts exploration, not a negative or invented level',()=>{
 const catalog={...fixture().catalog,items:[item('practice-new',{competencies:['planning']})]};
 const result=recommend({catalog});
 assert.deepEqual(result[0].reasonCodes,['explore_without_evidence']);
 assert.equal(result[0].explanation.evidenceStatus,'no_evidence');
 assert.equal(result[0].explanation.documentedGap,null);
 assert.deepEqual(result[0].evidenceRefs,[]);
});
test('D: pending reviews never masquerade as a documented gap',()=>{
 const catalog={...fixture().catalog,items:[item('practice-pending',{competencies:['data']})]};
 const result=recommend({catalog});
 assert.deepEqual(result[0].reasonCodes,['awaiting_human_review']);
 assert.equal(result[0].explanation.documentedGap,null);
 assert.equal(result[0].awardsCompetency,false);
});
test('D: incomplete coverage recommends collecting evidence without assessing incapacity',()=>{
 const catalog={...fixture().catalog,items:[item('practice-comms',{competencies:['communication']})]};
 const result=recommend({catalog});
 assert.equal(result[0].reasonCodes[0],'more_evidence_needed');
 assert.equal(result[0].explanation.documentedGap,null);
});
test('D: an explicit goal takes priority but never converts absent evidence into a reviewed gap',()=>{
 const catalog={...fixture().catalog,items:[item('practice-a'),item('practice-goal',{competencies:['planning']})]};
 const result=recommend({catalog,goals:[{key:'planning',target:3}]});
 assert.equal(result[0].activityId,'practice-goal');
 assert.equal(result[0].reasonCodes[0],'selected_goal');
 assert.equal(result[0].explanation.objectiveTarget,3);
 assert.equal(result[0].explanation.documentedGap,null);
});
test('D: stable deterministic order independent of unordered catalog input',()=>{
 const items=[item('z'),item('a'),item('m')],catalog=fixture().catalog;
 const before=recommend({catalog:{...catalog,items},limit:2});
 const after=recommend({catalog:{...catalog,items:items.toReversed()},limit:2});
 assert.deepEqual(before,after);
 assert.deepEqual(before.map(r=>r.activityId),['a','m']);
});
test('D: avoids oversaturating a single skill before recommending other covered skills',()=>{
 const items=[item('a'),item('b'),item('c',{competencies:['communication']})];
 const result=recommend({catalog:{...fixture().catalog,items},limit:3});
 assert.deepEqual(result.map(r=>r.activityId),['a','c','b']);
});
test('D: current complete empty catalog is legitimately empty, not a recommendation',()=>{
 assert.deepEqual(recommend({catalog:{...fixture().catalog,items:[]}}),[]);
});
test('D: unknown goal, duplicate catalog entry, invalid dependency and duplicate coverage fail closed',()=>{
 assert.throws(()=>recommend({goals:[{key:'unknown',target:3}]}),/INVALID_LEARNING_GOALS/);
 const baseline=fixture().catalog;
 assert.throws(()=>recommend({catalog:{...baseline,items:[item('a'),item('a')]}}),/INVALID_CATALOG_SNAPSHOT/);
 assert.throws(()=>recommend({catalog:{...baseline,items:[item('a',{prerequisiteIds:['a']})]}}),/INVALID_CATALOG_SNAPSHOT/);
 assert.throws(()=>recommend({coverage:{...coverage,competencies:[...rows,rows[0]]}}),/INVALID_COVERAGE_SNAPSHOT/);
});

test('D: a published course cannot impersonate a practice source',()=>{
 const item1=item('bad-source',{source:'published_course',kind:'practice'});
 assert.throws(()=>recommend({catalog:{...fixture().catalog,items:[item1]}}),/INVALID_CATALOG_SNAPSHOT/);
});
test('D: a revoked feature or missing entitlement never turns into a fallback course',()=>{
 const draft=item('hidden',{publication:'draft'});
 const disabled=item('disabled',{featureEnabled:false});
 const denied=item('no-access',{access:{...item('no-access').access,canStart:false}});
 assert.deepEqual(recommend({catalog:{...fixture().catalog,items:[draft,disabled,denied]}}),[]);
});

test('D: already achieved reviewed goals are not recycled as active gaps',()=>{
 const catalog={...fixture().catalog,items:[item('already-done',{competencies:['technical']})]};
 assert.deepEqual(recommend({catalog,goals:[{key:'technical',target:2}]}),[]);
});

test('D: catalog and canonical evidence captured at different instants fail closed',()=>{
 const input=fixture({coverage:{...coverage,readAt:'2026-10-26T19:59:59.000Z'}});
 assert.throws(()=>recommendLearningActivities(input),/INCONSISTENT_RECOMMENDATION_READ/);
});

test('D: continuity hint after top 50 can be selected without expanding the user-facing limit',()=>{
 const ids=Array.from({length:80},(_,i)=>'a'+String(i).padStart(2,'0'));
 const catalog={...fixture().catalog,items:[...ids.map(id=>item(id)),item('z-resume')]};
 const out=recommend({catalog,limit:3,priorityActivityIds:['z-resume']});
 assert.equal(out[0].activityId,'z-resume');
 assert.equal(out.length,3);
 assert.equal(out[0].assignsActivity,false);
});
test('D: continuity hint never bypasses publication, entitlements or prerequisites',()=>{
 const catalog={...fixture().catalog,items:[
  item('unpublished',{publication:'draft'}),
  item('revoked',{access:{...item('revoked').access,entitlementActive:false}}),
  item('blocked',{prerequisiteIds:['missing']}),
  item('eligible'),
 ]};
 const out=recommend({catalog,priorityActivityIds:['revoked','unpublished','blocked'],limit:4});
 assert.deepEqual(out.map(r=>r.activityId),['eligible']);
});
test('D: malformed or duplicated continuity hints fail closed',()=>{
 assert.throws(()=>recommend({priorityActivityIds:['safe','safe']}),/INVALID_RECOMMENDATION_INPUT/);
 assert.throws(()=>recommend({priorityActivityIds:['unsafe/route']}),/INVALID_RECOMMENDATION_INPUT/);
});

test('D: corrupt coverage source rows fail with domain error before recommendation selection',()=>{
 assert.throws(()=>recommend({coverage:{...coverage,competencies:[null]}}),/INVALID_COVERAGE_SNAPSHOT/);
 assert.throws(()=>recommend({coverage:{...coverage,competencies:[{key:'diagnosis'}]}}),/INVALID_COVERAGE_SNAPSHOT/);
});

test('D: a long review queue does not crowd out an eligible new learning activity',()=>{
 const wait=Array.from({length:80},(_,i)=>'a'+String(i).padStart(2,'0'));
 const catalog={...fixture().catalog,items:[...wait.map(id=>item(id)),item('z-open')]};
 const result=recommend({catalog,limit:5,deferredActivityIds:wait});
 assert.equal(result[0].activityId,'z-open');
 assert.equal(result.length,5);
 assert.equal(result[0].enrollsUser,false);
});
test('D: deferred hints cannot override current enrollment, permission or publication',()=>{
 const hidden=item('a-draft',{publication:'draft'});
 const blocked=item('b-no-licence',{access:{...item('b-no-licence').access,entitlementActive:false}});
 const allowed=item('z-open');
 const catalog={...fixture().catalog,items:[hidden,blocked,allowed]};
 const ids=['a-draft','b-no-licence'];
 assert.deepEqual(recommend({catalog,deferredActivityIds:ids}).map(x=>x.activityId),['z-open']);
});
test('D: invalid, duplicate or contradictory deferred hints fail closed',()=>{
 assert.throws(()=>recommend({deferredActivityIds:['x','x']}),/INVALID_RECOMMENDATION_INPUT/);
 assert.throws(()=>recommend({deferredActivityIds:['unsafe/path']}),/INVALID_RECOMMENDATION_INPUT/);
 assert.throws(()=>recommend({deferredActivityIds:['x'],priorityActivityIds:['x']}),
  /INVALID_RECOMMENDATION_INPUT/);
});

test('D: noncanonical coverage keys and fabricated catalog identifiers fail closed',()=>{
 const broken=[{...rows[0],key:'fictional_seniority_skill'},...rows.slice(1)];
 assert.throws(()=>recommend({coverage:{...coverage,competencies:broken}}),
  /INVALID_COVERAGE_SNAPSHOT/);
 const catalog={...fixture().catalog,items:[item(123)]};
 assert.throws(()=>recommend({catalog}),/INVALID_CATALOG_SNAPSHOT/);
});
test('D: numeric hint identifiers cannot be silently coerced into catalog keys',()=>{
 assert.throws(()=>recommend({priorityActivityIds:[123]}),/INVALID_RECOMMENDATION_INPUT/);
 assert.throws(()=>recommend({deferredActivityIds:[123]}),/INVALID_RECOMMENDATION_INPUT/);
});

test('D: automatic level 2 cannot be forged into a human-reviewed competency gap',()=>{
 const provisional=coverage.competencies.map(row=>row.key==='diagnosis'
   ?{...row,validatedLevel:2,independentCaseCount:3,belowTargetOnReviewedEvidence:true}
   :row);
 assert.throws(()=>recommend({coverage:{...coverage,competencies:provisional}}),
  /INVALID_COVERAGE_SNAPSHOT/);
});
test('D: a claimed reviewed gap with no required target is rejected',()=>{
 const inconsistent=coverage.competencies.map(row=>row.key==='diagnosis'
  ?{...row,requiredLevel:null,belowTargetOnReviewedEvidence:true}:row);
 assert.throws(()=>recommend({coverage:{...coverage,competencies:inconsistent}}),
  /INVALID_COVERAGE_SNAPSHOT/);
});

test('D: existing authorized started practice can continue after its skill goal is met',()=>{
 const catalog={...fixture().catalog,
  items:[item('already-started',{competencies:['technical']})]};
 const out=recommend({catalog,goals:[{key:'technical',target:2}],
  priorityActivityIds:['already-started']});
 assert.deepEqual(out.map(r=>r.activityId),['already-started']);
 assert.deepEqual(out[0].reasonCodes,['goal_reinforcement']);
 assert.equal(out[0].explanation.documentedGap,false);
 assert.equal(out[0].awardsCompetency,false);
});

test('D: inconsistent reviewed-gap truth cannot suppress a verified level-3 gap',()=>{
 const altered=coverage.competencies.map(row=>row.key==='diagnosis'
   ?{...row,belowTargetOnReviewedEvidence:false}:row);
 assert.throws(()=>recommend({coverage:{...coverage,competencies:altered}}),
  /INVALID_COVERAGE_SNAPSHOT/);
});
test('D: insufficient evidence cannot manufacture a measured-gap boolean',()=>{
 const altered=coverage.competencies.map(row=>row.key==='planning'
   ?{...row,belowTargetOnReviewedEvidence:false}:row);
 assert.throws(()=>recommend({coverage:{...coverage,competencies:altered}}),
  /INVALID_COVERAGE_SNAPSHOT/);
});

test('D: partial canonical matrices fail closed rather than silently omitting skills',()=>{
 const partial=coverage.competencies.slice(0,5);
 assert.equal(coverage.competencies.length,10);
 assert.throws(()=>recommend({coverage:{...coverage,competencies:partial}}),
  /INVALID_COVERAGE_SNAPSHOT/);
});
test('D: ten-row coverage with missing canonical key and a duplicate cannot pass',()=>{
 const broken=[...coverage.competencies.slice(0,9),coverage.competencies[0]];
 assert.throws(()=>recommend({coverage:{...coverage,competencies:broken}}),
  /INVALID_COVERAGE_SNAPSHOT/);
});

test('D: reviewed level cannot claim more independent cases than available sources',()=>{
 const tampered=coverage.competencies.map(row=>row.key==='diagnosis'
  ?{...row,sourceRefs:['review-1']}:row);
 assert.throws(()=>recommend({coverage:{...coverage,competencies:tampered}}),
  /INVALID_COVERAGE_SNAPSHOT/);
});
test('D: duplicated source references cannot create a fabricated reviewed gap',()=>{
 const tampered=coverage.competencies.map(row=>row.key==='diagnosis'
  ?{...row,sourceRefs:['review-1','review-1','review-2']}:row);
 assert.throws(()=>recommend({coverage:{...coverage,competencies:tampered}}),
  /INVALID_COVERAGE_SNAPSHOT/);
});
test('D: incomplete evidence status requires at least one actual canonical source',()=>{
 const tampered=coverage.competencies.map(row=>row.key==='communication'
  ?{...row,sourceRefs:[]}:row);
 assert.throws(()=>recommend({coverage:{...coverage,competencies:tampered}}),
  /INVALID_COVERAGE_SNAPSHOT/);
});

test('D: numeric prerequisite identifiers are rejected instead of coerced to strings',()=>{
 const catalog={...fixture().catalog,
   items:[item('practice-a',{prerequisiteIds:[123]})]};
 assert.throws(()=>recommend({catalog}),/INVALID_CATALOG_SNAPSHOT/);
});
test('D: duplicated or numeric completion identifiers invalidate academic history',()=>{
 const base=fixture().catalog;
 assert.throws(()=>recommend({catalog:{...base,completedItemIds:[123]}}),
   /INVALID_COMPLETION_SNAPSHOT/);
 assert.throws(()=>recommend({catalog:{...base,completedItemIds:['practice-a','practice-a']}}),
   /INVALID_COMPLETION_SNAPSHOT/);
});

test('D: recommendation authorization is literal true, not a truthy string',()=>{
 assert.throws(()=>recommend({scope:{...scope,canRecommend:'true'}}),/FORBIDDEN/);
 assert.throws(()=>recommend({scope:{...scope,canRecommend:1}}),/FORBIDDEN/);
});

test('D: catalog eligibility preserves microseconds at published availability boundaries',()=>{
 const f=fixture();
 f.catalog.items=[item('practice-a',{availableFrom:'2026-10-26T20:00:00.000001Z'})];
 assert.equal(recommendLearningActivities(f).length,0);
 f.catalog.items=[item('practice-a',{availableUntil:'2026-10-26T20:00:00.000001Z'})];
 assert.equal(recommendLearningActivities(f).length,1);
});
test('D: snapshots recorded one microsecond after now are not current reads',()=>{
 const f=fixture();
 f.catalog.checkedAt='2026-10-26T20:00:00.000001Z';
 assert.throws(()=>recommendLearningActivities(f),/CATALOG_UNAVAILABLE/);
 f.catalog.checkedAt=AT;f.coverage={...coverage,readAt:'2026-10-26T20:00:00.000001Z'};
 assert.throws(()=>recommendLearningActivities(f),/COVERAGE_UNAVAILABLE/);
});
