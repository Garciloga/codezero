import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {loadTs} from './helpers/load-typescript.mjs';
const rs=loadTs('lib/role-skills.ts'),aa=loadTs('lib/activity-attempts.ts'),{COMPETENCIES}=loadTs('lib/competency-matrix.ts');
const POSITIONS=['developer','tech_support_l1','tech_support_l2','tech_support_l3','customer_support','onboarding','customer_success','account_manager','key_account_manager','sdr_bdr','account_executive','pre_sales','project_manager','administrative_assistant','executive_assistant','manager_team_lead'];
test('eleven skills cover the Lote 5 scope with valid competencies, blocks and drills',()=>{
 assert.equal(rs.ROLE_SKILLS.length,11);
 const keys=rs.ROLE_SKILLS.map(s=>s.lab.key);assert.equal(new Set(keys).size,11);
 for(const k of ['skill-customer-communication','skill-discovery','skill-professional-writing','skill-working-languages','skill-incident-management','skill-qbr','skill-forecast-categories','skill-expansion','skill-retention','skill-applied-ai','skill-grc-basics'])assert.ok(keys.includes(k),k);
 for(const s of rs.ROLE_SKILLS){assert.match(s.lab.key,/^skill-[a-z0-9]+(-[a-z0-9]+)*$/);assert.ok(s.concept.length>60,s.lab.key);assert.ok(Object.hasOwn(rs.ROLE_SKILL_BLOCKS,s.block));
  assert.ok(s.competencies.length&&s.competencies.every(c=>Object.hasOwn(COMPETENCIES,c)),s.lab.key);
  for(const p of Object.keys(s.positions))assert.ok(POSITIONS.includes(p),p);
  for(const r of s.lab.rows)assert.equal(r.length,s.lab.columns.length,s.lab.key);
  assert.equal(s.lab.tasks.length,3);for(const t of s.lab.tasks)if(t.kind==='choice')assert.ok(t.answer>=0&&t.answer<t.options.length);}
});
test('5.1 position map: every position has at least two priority skills; ordering puts priorities first',()=>{
 for(const p of POSITIONS)assert.ok(rs.prioritySkillKeys(p).length>=2,p);
 const list=rs.skillsForPosition('customer_success');assert.equal(list[0].weight,'high');
 const ranks=list.map(x=>x.weight==='high'?0:x.weight==='medium'?1:2);assert.deepEqual(ranks,[...ranks].sort((a,b)=>a-b));
 assert.deepEqual(rs.prioritySkillKeys(null),[]);assert.equal(rs.skillsForPosition(null).every(x=>x.weight===null),true);
});
test('numeric drill answers match their data',()=>{
 const lab=k=>rs.ROLE_SKILLS.find(s=>s.lab.key===k).lab;
 const qbr=lab('skill-qbr');assert.equal(qbr.tasks[0].answer,qbr.rows.filter(r=>r[0]==='Usuarios activos'?r[2]>=r[1]:r[2]<=r[1]).length);
 const ret=lab('skill-retention').rows[0];assert.ok(Math.abs(lab('skill-retention').tasks[0].answer-(ret[1]-ret[2])*100/ret[1])<0.1);
 const grc=lab('skill-grc-basics');assert.equal(grc.tasks[0].answer,Math.max(...grc.rows.map(r=>r[1]*r[2])));
 const exp=lab('skill-expansion');assert.equal(exp.tasks[0].answer,exp.rows[1][1]*100/exp.rows[0][1]);
});
test('skills use the Lote 4 engine but stay out of the tool-lab summary',()=>{
 const e=aa.findLab('skill-qbr');assert.equal(e.level,'skill');assert.equal(e.version,rs.ROLE_SKILLS_VERSION);
 assert.ok(!aa.TOOL_LAB_ENTRIES.some(x=>x.level==='skill'));assert.equal(aa.TOOL_LAB_ENTRIES.length,11);
 const g=aa.gradeLabAttempt(e,[1,0,0]);assert.deepEqual([g.correct,g.total],[3,3]);
 const skills=aa.LAB_ENTRIES.filter(x=>x.level==='skill');const rows=[{activity_key:'skill-qbr',attempts:1,best_correct:3,total:3,mastered:true,last_at:'2026-10-23'},{activity_key:'survey-nps',attempts:2,best_correct:3,total:3,mastered:true,last_at:'2026-10-22'}];
 assert.deepEqual(aa.summarizeProgress(rows,skills),{labs:11,started:1,mastered:1,attempts:1});assert.equal(aa.summarizeProgress(rows).mastered,1);
});
test('company page reads positions only for members the progress RPC already authorized',()=>{
 const src=fs.readFileSync('app/teams/[organizationId]/skills/page.tsx','utf8');
 assert.match(src,/organization_activity_progress/);assert.match(src,/\.in\('user_id',ids\)/);assert.match(src,/if\(error\)notFound\(\)/);
});
