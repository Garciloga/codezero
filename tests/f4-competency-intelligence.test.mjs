import test from 'node:test';
import assert from 'node:assert/strict';
import {COMPETENCIES,DEFAULT_JOB_PROFILES,LEVEL_SEMANTICS,LEVEL_LABELS,competencyProfile} from '../lib/competency-matrix.ts';
import {canonicalCompetencyView,compareCompetencyViews,competencyViewsAsOf,COMPETENCY_CONTRACT_VERSION} from '../lib/detroid/competency-view.ts';
import {activityCompetencyLinks,validateCompetencyLinks,competencyCorrespondences,CAREER_DIMENSION_RELATIONS,transferableCompetencies,positionCompetencies} from '../lib/competency-registry.ts';
import {CAREER_DIMENSIONS} from '../lib/career-guidance.ts';
import {detroidNodeProvenance,FIRST_CHAPTER_EVIDENCE_MAPPING as MAPPING} from '../lib/detroid/evidence-mapping.ts';

const now=new Date('2026-10-26T12:00:00Z'),scope={userId:'u',organizationId:'o'};
const row=(id,patch={})=>({id,user_id:'u',organization_id:'o',activity_key:id,independent_key:id,kind:'deliverable',competency_scores:{communication:3},assistance:'independent',review_source:'manager',observed_at:'2026-10-01T12:00:00Z',critical_errors:[],...patch});
const profile=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success');
const view=(rows,s=scope,p=profile,at=now)=>canonicalCompetencyView(rows,s,p,at);
const comm=v=>v.competencies.find(c=>c.key==='communication');

test('G3 keeps ten canonical keys, levels 0–4 and versioned semantics',()=>{
 assert.equal(Object.keys(COMPETENCIES).length,10);
 assert.deepEqual(LEVEL_SEMANTICS.map(l=>l.level),[0,1,2,3,4]);
 assert.equal(LEVEL_SEMANTICS.length,LEVEL_LABELS.length);
 assert.equal(LEVEL_SEMANTICS[0].meaning,'insufficient_evidence');
 const v=view([]);assert.equal(v.contractVersion,COMPETENCY_CONTRACT_VERSION);assert.equal(v.definitionsVersion,'competency-definitions-v1');
});
test('G3 profile consistency: canonical view keeps exact legacy levels and counts',()=>{
 const rows=['a','b','c'].map(id=>row(id)).concat(row('d',{competency_scores:{data:2},review_source:'auto',kind:'exercise'}));
 const legacy=competencyProfile(rows,profile,now),v=view(rows);
 for(const [i,c] of v.competencies.entries()){assert.equal(c.validatedLevel,legacy.competencies[i].level||null);assert.equal(c.independentCaseCount,legacy.competencies[i].count);}
});
test('G3 no-data, pending and reviewed states are distinct and never zero',()=>{
 assert.ok(view([]).competencies.every(c=>c.reviewState==='no_data'&&c.validatedLevel===null));
 const pending=view(['a','b','c'].map(id=>row(id,{review_source:'self',activity_key:'cs-decision-evidence-v2'})));
 assert.equal(comm(pending).reviewState,'pending_review');assert.equal(comm(pending).evidenceDiversity.awaitingReview,3);
 const auto=view([row('a',{review_source:'auto',kind:'exercise'})]);assert.equal(comm(auto).reviewState,'unreviewed');
 const reviewed=view(['a','b','c'].map(id=>row(id)));assert.equal(comm(reviewed).reviewState,'reviewed');assert.equal(comm(reviewed).validatedLevel,3);
});
test('G3 evidence quantity and diversity: repeats of one case do not add independence',()=>{
 const repeats=['a','b','c'].map(id=>row(id,{independent_key:'same-case',activity_key:'same'}));
 const v=comm(view(repeats));assert.equal(v.independentCaseCount,1);assert.equal(v.evidenceDiversity.activities,1);assert.equal(v.validatedLevel,null);
 const diverse=comm(view([row('a'),row('b',{kind:'project'}),row('c',{kind:'capstone'})]));
 assert.equal(diverse.evidenceDiversity.activities,3);assert.deepEqual(diverse.evidenceDiversity.kinds,['capstone','deliverable','project']);
});
test('G3 duplicate ids never double count; conflicting payloads are rejected',()=>{
 const a=row('a');assert.deepEqual(view([a,a,row('b'),row('c')]),view([a,row('b'),row('c')]));
 assert.throws(()=>view([a,{...a,competency_scores:{communication:4}}]),/CONFLICTING_EVIDENCE_ID/);
});
test('G3 corrected review supersedes the self record of the same case',()=>{
 const self=row('s',{independent_key:'case-1',review_source:'self',competency_scores:{communication:4},observed_at:'2026-10-02T12:00:00Z'});
 const fix=row('m',{independent_key:'case-1',review_source:'manager',competency_scores:{communication:2},observed_at:'2026-10-01T12:00:00Z'});
 const c=comm(view([self,fix]));assert.deepEqual(c.sourceRefs,['m']);assert.equal(c.reviewState,'reviewed');assert.equal(c.evidenceDiversity.awaitingReview,0);
});
test('G3 comparison by date/context; organization change and profile change are not comparable',()=>{
 const rows=[row('a',{observed_at:'2026-06-01T12:00:00Z'}),row('b',{observed_at:'2026-06-02T12:00:00Z'}),row('c',{observed_at:'2026-10-01T12:00:00Z'})];
 const [before,after]=competencyViewsAsOf(rows,scope,profile,[now,new Date('2026-07-01T00:00:00Z')]);
 const cmp=compareCompetencyViews(before,after);assert.equal(cmp.status,'comparable');
 const r=cmp.rows.find(x=>x.key==='communication');assert.equal(r.before,null);assert.equal(r.after,3);assert.equal(r.change,'first_validation');assert.deepEqual(r.newSources,['c']);
 assert.equal(cmp.rows.find(x=>x.key==='data').change,'no_data');
 assert.equal(compareCompetencyViews(after,before).reason,'not_chronological');
 assert.equal(compareCompetencyViews(before,view(rows,{userId:'u',organizationId:'other'})).reason,'different_context');
 assert.equal(compareCompetencyViews(before,view(rows,scope,null)).reason,'different_profile_version');
});
test('G3 multi-tenant isolation: other users and tenants never reach the view',()=>{
 const rows=[row('a'),row('x',{organization_id:'other'}),row('y',{user_id:'v'}),row('z',{organization_id:null})];
 assert.deepEqual(comm(view(rows)).sourceRefs,['a']);
 assert.deepEqual(comm(view(rows,{userId:'u',organizationId:null})).sourceRefs,['z']);
});
test('G3 registry: unique versioned links over canonical keys; practice never feeds history',()=>{
 const links=validateCompetencyLinks(activityCompetencyLinks());
 assert.ok(links.length>400);
 assert.ok(links.filter(l=>l.sourceType==='role_skill_drill'||l.sourceType==='detroid_node').every(l=>!l.feedsCanonicalHistory));
 assert.throws(()=>validateCompetencyLinks([links[0],links[0]]),/DUPLICATE_COMPETENCY_LINK/);
 assert.throws(()=>validateCompetencyLinks([{...links[0],competencies:['leadership']}]),/INVALID_COMPETENCY_LINK/);
 assert.throws(()=>validateCompetencyLinks([{...links[0],evidenceKind:'decision_observation'}]),/PRACTICE_CANNOT_FEED_HISTORY/);
 assert.equal(competencyCorrespondences(links).length,10);
});
test('G3 Detroid node provenance is versioned and covers every decision node',()=>{
 const nodes=detroidNodeProvenance();assert.equal(nodes.length,MAPPING.links.length);
 assert.ok(nodes.every(n=>n.nodeRef===`account-in-risk@1#${n.nodeId}`&&n.rubricVersion===MAPPING.rubricVersion));
 assert.throws(()=>detroidNodeProvenance([MAPPING,MAPPING]),/DUPLICATE_NODE_PROVENANCE/);
});
test('G3 career preferences relate but never equal validated levels',()=>{
 assert.equal(CAREER_DIMENSION_RELATIONS.length,CAREER_DIMENSIONS.length);
 assert.ok(CAREER_DIMENSION_RELATIONS.every(r=>r.grantsLevel===false&&r.competencies.every(k=>k in COMPETENCIES)));
 assert.equal(CAREER_DIMENSION_RELATIONS.find(r=>r.dimension==='autonomy').relation,'no_equivalent');
});
test('G3 position competencies and transferable relations use the canonical view only',()=>{
 const cs=profile,am=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='account_manager');
 assert.equal(positionCompetencies(cs).length,10);
 const none=transferableCompetencies(cs,am);assert.ok(none.every(r=>r.state==='no_validated_evidence'&&r.validatedLevel===null));
 const shared=none.filter(r=>r.sharedFocus).map(r=>r.key);assert.ok(shared.includes('communication')&&shared.includes('planning'));
 const v=view(['a','b','c'].map(id=>row(id)));
 assert.equal(transferableCompetencies(cs,am,v).find(r=>r.key==='communication').state,'validated_meets_target');
 assert.throws(()=>transferableCompetencies(cs,cs),/SAME_POSITION/);
});
test('G6 related positions share focus, use canonical state only and never score people',async()=>{
 const {relatedPositions}=await import('../lib/competency-registry.ts');
 const v=view(['a','b','c'].map(id=>row(id)));
 const r=relatedPositions(profile,[...DEFAULT_JOB_PROFILES,{...profile,version:9}],v);
 assert.ok(r.length>0&&r.length<=3);assert.ok(r.every(p=>p.positionKey!=='customer_success'&&p.competencies.length>=2));
 for(const p of r)for(const c of p.competencies)assert.ok(['no_validated_evidence','validated_meets_target','validated_below_target'].includes(c.state));
 assert.ok(!JSON.stringify(r).includes('score'));assert.deepEqual(relatedPositions(null,DEFAULT_JOB_PROFILES,v),[]);
});
test('G3 Academy course links: owner-approved table reaches the registry as practice-only, never history',async()=>{
 const {ACADEMY_COURSE_LINK_PROPOSAL,validateAcademyLinks,approvedAcademyLinks}=await import('../lib/academy-competency-links.ts');
 assert.equal(validateAcademyLinks().length,19);assert.ok(ACADEMY_COURSE_LINK_PROPOSAL.every(l=>l.primary.every(k=>k in COMPETENCIES)));
 assert.equal(approvedAcademyLinks().length,19);assert.ok(approvedAcademyLinks().every(l=>l.approvedBy==='owner:Garciloga'&&l.approvedAt==='2026-10-27'));
 const academy=activityCompetencyLinks().filter(l=>l.sourceType==='academy_course');
 assert.equal(academy.length,19);assert.ok(academy.every(l=>l.feedsCanonicalHistory===false&&l.evidenceKind==='practice_only'));
 validateCompetencyLinks(activityCompetencyLinks());
 const unapproved=ACADEMY_COURSE_LINK_PROPOSAL.map((l,i)=>i?l:{...l,approvedBy:null,approvedAt:null});
 assert.equal(approvedAcademyLinks(unapproved).length,18);
 assert.throws(()=>validateAcademyLinks(unapproved.slice(1)),/ACADEMY_LINKS_INCOMPLETE/);
 assert.throws(()=>validateAcademyLinks([{...unapproved[1],approvedAt:null},...unapproved.slice(2),unapproved[0]]),/INVALID_ACADEMY_LINK/);
});
