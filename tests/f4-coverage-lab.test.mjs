import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
import {canonicalCompetencyView} from '../lib/detroid/competency-view.ts';
import {teamCoverage,coverageEvolution,hypotheticalCoverage,MIN_GROUP_SIZE} from '../lib/competency-coverage.ts';
import {validateLabTemplate,templatesForPosition,proposeLabAssignments,participantEvaluationPlan,coachingSuggestions} from '../lib/corporate-lab.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {FIRST_CHAPTER_EVIDENCE_MAPPING as MAPPING} from '../lib/detroid/evidence-mapping.ts';

const now=new Date('2026-10-26T12:00:00Z'),profile=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success');
const row=(u,id,patch={})=>({id:u+id,user_id:u,organization_id:'o',activity_key:id,independent_key:u+id,kind:'deliverable',competency_scores:{communication:3},assistance:'independent',review_source:'manager',observed_at:'2026-10-01T12:00:00Z',critical_errors:[],...patch});
const viewFor=(u,rows,org='o',at=now)=>canonicalCompetencyView(rows,{userId:u,organizationId:org},profile,at);
function team(n,{validated=0,pending=0}={}){
 const members=[],views=new Map();
 for(let i=0;i<n;i++){
  const u='u'+i;members.push({userId:u,active:true,positionKey:'customer_success',teamIds:['t1']});
  const rows=i<validated?['a','b','c'].map(id=>row(u,id)):i<validated+pending?['a','b','c'].map(id=>row(u,id,{review_source:'self',activity_key:'cs-decision-evidence-v2'})):[];
  views.set(u,viewFor(u,rows));
 }
 return {organizationId:'o',members,views};
}
const comm=c=>c.cells.find(x=>x.key==='communication');

test('G13 aggregate coverage with denominators and uncertainty bounds, no per-person rows',()=>{
 const c=teamCoverage(team(8,{validated:3,pending:2}));
 const cell=comm(c);assert.equal(cell.suppressed,false);assert.equal(cell.denominator,8);
 assert.equal(cell.metTarget,3);assert.equal(cell.pendingReview,2);assert.equal(cell.insufficient,3);
 assert.deepEqual(cell.coverage,{lower:0.375,upper:1});
 assert.equal(c.disclaimer,'training_coverage_not_productivity');assert.equal(c.kind,'observed');
 assert.ok(!JSON.stringify(c).includes('"u1"'),'no identities in the aggregate');
});
test('G13 small populations are suppressed; filters cannot shrink below the minimum',()=>{
 const c=teamCoverage(team(MIN_GROUP_SIZE-1,{validated:2}));
 assert.ok(c.cells.every(x=>x.suppressed&&x.reason==='small_population'));assert.equal(c.population,null);
 assert.ok(teamCoverage({...team(8),minGroupSize:2}).minGroupSize>=MIN_GROUP_SIZE);
 assert.ok(teamCoverage({...team(8),filters:{team:'other'}}).cells.every(x=>x.suppressed));
});
test('G13 inactive members are excluded; missing reads are unknown, not zero',()=>{
 const t=team(6,{validated:6});t.members[0].active=false;
 assert.equal(comm(teamCoverage(t)).denominator,5);
 const missing=team(6,{validated:6});missing.views.delete('u0');
 const cell=comm(teamCoverage(missing));assert.equal(cell.unavailable,1);assert.equal(cell.coverage.lower,0.833);assert.equal(cell.coverage.upper,1);
});
test('G13 multi-tenant: a view from another organization is rejected',()=>{
 const t=team(6);t.views.set('u0',viewFor('u0',[],'other'));
 assert.throws(()=>teamCoverage(t),/CROSS_CONTEXT_VIEW/);
 const personal=team(6);personal.views.set('u0',viewFor('u0',[],null));
 assert.throws(()=>teamCoverage(personal),/CROSS_CONTEXT_VIEW/);
});
test('G13 evolution by period and labeled hypothetical scenario bounded by reachable people',()=>{
 const t=team(6,{validated:2});
 const earlier={...t,views:new Map([...t.members].map(m=>[m.userId,viewFor(m.userId,[],'o',new Date('2026-09-01T00:00:00Z'))]))};
 const evo=coverageEvolution([{at:'2026-10-26',input:t},{at:'2026-09-01',input:earlier}]);
 assert.deepEqual(evo.map(e=>e.at),['2026-09-01','2026-10-26']);
 assert.equal(comm(evo[0].coverage).metTarget,0);assert.equal(comm(evo[1].coverage).metTarget,2);
 const h=hypotheticalCoverage(evo[1].coverage,{competency:'communication',peopleReachingTarget:99});
 assert.equal(h.kind,'hypothetical');assert.equal(h.isPrediction,false);assert.equal(h.assumedPeople,4);assert.equal(h.hypotheticalLower,1);
 assert.equal(hypotheticalCoverage(teamCoverage(team(2)),{competency:'communication',peopleReachingTarget:1}).status,'not_available');
});

const template={templateKey:'cs-am-renewal',version:1,positionKeys:['customer_success','account_manager'],mapping:MAPPING,
 reviewCriteria:MAPPING.links.map(l=>({criterionKey:l.criterionKey,description:'Revisión humana del criterio '+l.criterionKey,reviewerRole:'manager',requiresHumanReview:true}))};
test('G17 template validation links rubric criteria, competencies and positions',()=>{
 const v=validateLabTemplate(template,FIRST_CHAPTER);assert.ok(v.competencies.includes('diagnosis'));
 assert.throws(()=>validateLabTemplate({...template,reviewCriteria:template.reviewCriteria.slice(1)},FIRST_CHAPTER),/INCOMPLETE_REVIEW_CRITERIA/);
 assert.throws(()=>validateLabTemplate({...template,positionKeys:['ceo']},FIRST_CHAPTER),/UNKNOWN_POSITION/);
 assert.throws(()=>validateLabTemplate({...template,mapping:{...MAPPING,scenarioVersion:2}},FIRST_CHAPTER),/INVALID_EVIDENCE_MAPPING/);
 assert.equal(templatesForPosition([template],profile)[0].template,template);
 assert.equal(templatesForPosition([template],DEFAULT_JOB_PROFILES.find(p=>p.position_key==='developer')).length,0);
});
test('G17 assignment proposals: inactive, other tenant, repeats and pending reviews are skipped; never assigned',()=>{
 const base=u=>({userId:u,active:true,view:viewFor(u,[]),caseFamilies:[]});
 const r=proposeLabAssignments(template,[
  base('e'),{...base('a'),active:false},{...base('b'),view:viewFor('b',[],'other')},
  {...base('c'),caseFamilies:[{caseFamilyKey:MAPPING.caseFamilyKey,reviewed:true}]},
  {...base('d'),caseFamilies:[{caseFamilyKey:MAPPING.caseFamilyKey,reviewed:false}]}],'o');
 assert.deepEqual(r.proposals.map(p=>p.userId),['e']);
 assert.ok(r.proposals.every(p=>p.isAssignment===false&&p.requiresLeaderApproval===true&&p.state==='proposed'));
 assert.deepEqual(r.skipped.map(s=>[s.userId,s.reason]),[['a','inactive'],['b','other_context'],['c','repeat_no_new_evidence'],['d','awaiting_review']]);
});
test('G17 differentiated evaluation and coaching suggestions',()=>{
 const plan=participantEvaluationPlan(template,['y','x','x']);
 assert.equal(plan.individual.length,2*MAPPING.links.length);assert.equal(plan.sharedOutcome.attributableToIndividuals,false);
 assert.equal(plan.sharedOutcome.grantsLevel,false);assert.throws(()=>participantEvaluationPlan(template,[]),/NO_PARTICIPANTS/);
 const s=coachingSuggestions(template,viewFor('u',['a','b','c'].map(id=>row('u',id))));
 assert.equal(s.find(x=>x.key==='communication').suggestion,'sustain_with_reevaluation');
 assert.equal(s.find(x=>x.key==='diagnosis').suggestion,'guided_practice_with_mentor');
});
test('G17 approved catalog validates against the real scenario and serves its positions',async()=>{
 const {LAB_CASE_TEMPLATES}=await import('../lib/corporate-lab.ts');
 for(const t of LAB_CASE_TEMPLATES)assert.ok(validateLabTemplate(t,FIRST_CHAPTER).competencies.length);
 assert.equal(templatesForPosition(LAB_CASE_TEMPLATES,profile).length,1);
 assert.ok(LAB_CASE_TEMPLATES.every(t=>t.reviewCriteria.every(c=>c.requiresHumanReview)));
 const {labCriterionCopy}=await import('../lib/localization/competency-provenance.ts');
 for(const l of ['es','en','pt','fr'])for(const t of LAB_CASE_TEMPLATES)for(const c of t.reviewCriteria)assert.ok(labCriterionCopy(l,c.criterionKey));
});
test('G13 differencing protection: a filter excluding 1..4 active people is suppressed',()=>{
 const t=team(8,{validated:3});
 t.members[0].teamIds=['t2'];
 const one=teamCoverage({...t,filters:{team:'t1'}});
 assert.ok(one.cells.every(c=>c.suppressed&&c.reason==='complement_too_small'));assert.equal(one.population,null);
 for(let i=0;i<5;i++)t.members[i].teamIds=['t2'];
 const t1=team(13,{validated:3});for(let i=0;i<5;i++)t1.members[i].teamIds=['t2'];
 assert.equal(teamCoverage({...t1,filters:{team:'t1'}}).population,8,'complement of 5 is safe');
 assert.equal(teamCoverage(t).population,8,'unfiltered read is not affected');
});
