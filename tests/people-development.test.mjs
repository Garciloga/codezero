import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {loadTs} from './helpers/load-typescript.mjs';
const pd=loadTs('lib/people-development.ts'),rs=loadTs('lib/role-skills.ts');
const POSITIONS=Object.keys(pd.POSITION_FAMILY),SKILL_KEYS=rs.ROLE_SKILLS.map(s=>s.lab.key);
test('onboarding: nine milestones, three per phase, keys match the database format',()=>{
 assert.equal(pd.ONBOARDING_MILESTONES.length,9);
 for(const ph of [30,60,90])assert.equal(pd.ONBOARDING_MILESTONES.filter(m=>m.phase===ph).length,3);
 for(const m of pd.ONBOARDING_MILESTONES){assert.match(m.key,/^d(30|60|90)-[a-z0-9]+(-[a-z0-9]+)*$/);assert.ok(m.key.startsWith('d'+m.phase));}
 assert.deepEqual(pd.MANUAL_MILESTONE_KEYS.length,6);
});
test('evaluation: manual needs confirmation, skills read company practice, plan reads plan',()=>{
 const pos='customer_success',prio=rs.prioritySkillKeys(pos);
 const empty=pd.evaluateOnboarding({confirmed:[],mastered_skills:[],has_plan:false},pos);assert.equal(empty.done,0);
 const two=pd.evaluateOnboarding({confirmed:['d30-tools-ready'],mastered_skills:prio.slice(0,2),has_plan:true},pos);
 const done=k=>two.items.find(i=>i.key===k).done;
 assert.equal(done('d30-tools-ready'),true);assert.equal(done('d30-two-priority-skills'),true);assert.equal(done('d60-priority-skills'),prio.length<=2);assert.equal(done('d90-development-plan'),true);
 const all=pd.evaluateOnboarding({confirmed:pd.MANUAL_MILESTONE_KEYS,mastered_skills:prio,has_plan:true},pos);assert.equal(all.done,9);assert.deepEqual(all.phases.map(p=>p.done),[3,3,3]);
 const noPos=pd.evaluateOnboarding({confirmed:[],mastered_skills:SKILL_KEYS,has_plan:false},null);assert.equal(noPos.items.find(i=>i.key==='d30-two-priority-skills').done,false);
});
test('every position has a playbook whose skills exist, and career paths point to real positions',()=>{
 for(const p of POSITIONS){const pb=pd.playbookFor(p);assert.ok(pb,p);assert.equal(pb.steps.length,4);for(const k of pb.skills)assert.ok(SKILL_KEYS.includes(k),k);
  for(const n of pd.CAREER_NEXT[p])assert.ok(POSITIONS.includes(n)&&n!==p,`${p}->${n}`);}
 assert.equal(pd.playbookFor(null),null);assert.equal(pd.playbookFor('unknown'),null);
});
test('career gaps are the next position priority skills not yet mastered',()=>{
 const opts=pd.careerOptions('customer_support',['skill-customer-communication']);
 assert.deepEqual(opts.map(o=>o.position),['customer_success','tech_support_l2']);
 for(const o of opts){const prio=rs.prioritySkillKeys(o.position);assert.equal(o.priority,prio.length);assert.equal(o.ready+o.gaps.length,prio.length);assert.ok(!o.gaps.includes('skill-customer-communication'));}
 assert.deepEqual(pd.careerOptions(null,[]),[]);assert.deepEqual(pd.careerOptions('manager_team_lead',[]),[]);
});
test('employability evidence lists only verified items',()=>{
 const e=pd.employabilityEvidence(['skill-qbr','survey-nps','unknown'],1,2);assert.deepEqual(e.skills,['QBR']);assert.equal(e.hasEvidence,true);
 assert.equal(pd.employabilityEvidence([],0,0).hasEvidence,false);
});
test('milestone route accepts only manual keys and defers authorization to the RPC',()=>{
 const src=fs.readFileSync('app/api/onboarding/milestone/route.ts','utf8'),sql=fs.readFileSync('supabase/migrations/20261023120000_people_development.sql','utf8');
 assert.match(src,/MANUAL_MILESTONE_KEYS\.includes\(key\)/);assert.match(src,/set_onboarding_milestone_v2/);assert.match(src,/trustedWorkspaceMutation/);assert.match(src,/p_actor:session\.user\.id/);
 assert.match(sql,/if p_actor=p_user then raise exception 'FORBIDDEN'/);assert.match(sql,/can_manage/);assert.doesNotMatch(sql,/\b(drop|delete)\b/i);
});
