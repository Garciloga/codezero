import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
import {canonicalCompetencyView} from '../lib/detroid/competency-view.ts';
import {proposeCourseAssignments,MAX_PROPOSALS_PER_PERSON} from '../lib/course-assignment-proposals.ts';
import {ACADEMY_COURSE_LINK_PROPOSAL} from '../lib/academy-competency-links.ts';
import {validDraftAssignment} from '../lib/draft-course-assignment-policy.ts';

const now=new Date('2026-10-26T12:00:00Z'),profile=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success');
const ev=(u,id,patch={})=>({id:u+id,user_id:u,organization_id:'o',activity_key:id,independent_key:u+id,kind:'deliverable',competency_scores:{diagnosis:2},assistance:'guided',review_source:'manager',observed_at:'2026-10-01T12:00:00Z',critical_errors:[],...patch});
const view=(u,rows,org='o')=>canonicalCompetencyView(rows,{userId:u,organizationId:org},profile,now);
const gap=u=>['a','b','c'].map(id=>ev(u,id));                        // diagnosis 2 vs expected 3, reviewed
const cand=(u,rows,patch={})=>({userId:u,active:true,view:view(u,rows),assignedCourses:[],...patch});

test('reviewed gap yields an explained proposal that fits the existing assignment form',()=>{
 const r=proposeCourseAssignments([cand('u',gap('u'))],'o');
 assert.equal(r.proposals.length,1);const p=r.proposals[0];
 assert.equal(p.competency,'diagnosis');assert.equal(p.course,'industry_cases','diagnosis first, then best fit with the CS profile (data/planning expected 3)');
 assert.equal(p.emphasis,'focused');assert.deepEqual(p.reasonCodes,['observed_gap_after_review']);
 assert.equal(p.currentValidatedLevel,2);assert.equal(p.targetLevel,3);assert.deepEqual(p.evidenceRefs,['ua','ub','uc']);
 assert.equal(p.isAssignment,false);assert.equal(p.requiresLeaderApproval,true);assert.equal(r.changesLevels,false);
 assert.ok(validDraftAssignment({course:p.course,competency:p.competency,emphasis:p.emphasis,dueAt:'2027-01-15'}));
});
test('missing evidence, pending review and met targets never produce proposals',()=>{
 const pending=['a','b','c'].map(id=>ev('p',id,{review_source:'self',activity_key:'cs-decision-evidence-v2'}));
 const met=['a','b','c'].map(id=>ev('m',id,{competency_scores:{diagnosis:3},assistance:'independent'}));
 const r=proposeCourseAssignments([cand('n',[]),cand('p',pending),cand('m',met)],'o');
 assert.equal(r.proposals.length,0);assert.ok(r.skipped.every(s=>s.reason==='no_observed_gap'));
});
test('inactive and other-tenant people are skipped; order is neutral by id, not by gap',()=>{
 const big=['a','b','c'].map(id=>ev('a',id,{competency_scores:{diagnosis:1}}));
 const r=proposeCourseAssignments([cand('z',gap('z')),cand('a',big),cand('x',gap('x'),{active:false}),{...cand('y',gap('y')),view:view('y',gap('y'),'other')}],'o');
 assert.deepEqual(r.proposals.map(p=>p.userId),['a','z']);
 assert.deepEqual(r.skipped.map(s=>[s.userId,s.reason]),[['x','inactive'],['y','other_context']]);
});
test('already assigned courses are not proposed again; at most two per person, one per competency',()=>{
 const rows=[...gap('u'),...['d','e','f'].map(id=>ev('u',id,{competency_scores:{data:1}})),...['g','h','i'].map(id=>ev('u',id,{competency_scores:{negotiation:2}}))];
 const r=proposeCourseAssignments([cand('u',rows,{assignedCourses:['industry_cases']})],'o');
 assert.ok(r.proposals.length<=MAX_PROPOSALS_PER_PERSON);assert.ok(r.proposals.every(p=>p.course!=='industry_cases'));
 assert.equal(new Set(r.proposals.map(p=>p.competency)).size,r.proposals.length);
 assert.equal(r.proposals[0].competency,'data');assert.equal(r.proposals[0].emphasis,'intensive','largest reviewed gap first within a person');
});
test('unapproved links are ignored',()=>{
 const none=ACADEMY_COURSE_LINK_PROPOSAL.map(l=>({...l,approvedBy:null,approvedAt:null}));
 const r=proposeCourseAssignments([cand('u',gap('u'))],'o',none);
 assert.equal(r.proposals.length,0);assert.deepEqual(r.skipped,[{userId:'u',reason:'no_matching_course'}]);
});
