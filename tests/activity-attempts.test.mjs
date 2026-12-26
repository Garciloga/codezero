import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {loadTs} from './helpers/load-typescript.mjs';
const aa=loadTs('lib/activity-attempts.ts');const {TOOL_LABS_ADVANCED}=loadTs('lib/tool-labs-advanced.ts');
test('catalog: 3 core + 8 advanced labs, unique slug keys, well-formed tasks',()=>{
 assert.equal(aa.LAB_ENTRIES.filter(e=>e.level==='basic').length,3);assert.equal(TOOL_LABS_ADVANCED.length,8);
 const keys=aa.LAB_ENTRIES.map(e=>e.lab.key);assert.equal(new Set(keys).size,keys.length);
 for(const {lab} of aa.LAB_ENTRIES){assert.match(lab.key,/^[a-z0-9]+(-[a-z0-9]+)*$/);assert.ok(lab.tasks.length>=3&&lab.tasks.length<=20,lab.key);
  for(const r of lab.rows)assert.equal(r.length,lab.columns.length,lab.key);
  for(const t of lab.tasks)if(t.kind==='choice')assert.ok(Number.isInteger(t.answer)&&t.answer>=0&&t.answer<t.options.length,lab.key);}
});
test('advanced answers are consistent with their data',()=>{
 const lab=k=>TOOL_LABS_ADVANCED.find(l=>l.key===k),ans=(k,i)=>lab(k).tasks[i].answer;
 assert.equal(ans('spreadsheet-mrr-movement',0),lab('spreadsheet-mrr-movement').rows.reduce((n,r)=>n+r[1],0));
 const nps=lab('survey-nps').rows,total=nps.reduce((n,r)=>n+r[1],0),pct=f=>nps.filter(r=>f(r[0])).reduce((n,r)=>n+r[1],0)*100/total;
 assert.equal(ans('survey-nps',1),pct(s=>s>=9)-pct(s=>s<=6));
 const times=lab('helpdesk-response-times').rows.map(r=>r[1]).sort((a,b)=>a-b);assert.equal(ans('helpdesk-response-times',0),times[3]);
 assert.equal(ans('helpdesk-response-times',1),lab('helpdesk-response-times').rows.filter(r=>r[1]>r[2]).length);
 assert.equal(ans('crm-weighted-forecast',0),lab('crm-weighted-forecast').rows.reduce((n,r)=>n+r[2]*r[3]/100,0));
 assert.equal(ans('cs-health-score',0),lab('cs-health-score').rows.reduce((n,r)=>n+r[1]*r[2]/100,0));
 assert.equal(ans('api-error-logs',1),lab('api-error-logs').rows.reduce((n,r)=>n+r[2],0));
});
test('server grade: validates shape, unanswered counts as incorrect, never trusts a client score',()=>{
 const e=aa.findLab('survey-nps');assert.equal(aa.findLab('nope'),null);assert.equal(aa.findLab(42),null);
 const g=aa.gradeLabAttempt(e,['50 %','35',0]);assert.deepEqual([g.correct,g.total],[3,3]);
 const partial=aa.gradeLabAttempt(e,['49',null,1]);assert.deepEqual(partial.results,[false,false,false]);assert.deepEqual(partial.display,[false,null,false]);
 for(const bad of [null,'x',[1,2],['1','2',7],['1','2',0.5],['x'.repeat(41),'1',0],[{},'1',0]])assert.equal(aa.gradeLabAttempt(e,bad),null,JSON.stringify(bad));
});
test('progress summaries: personal and per company member',()=>{
 const rows=[{activity_key:'survey-nps',attempts:2,best_correct:3,total:3,mastered:true,last_at:'2026-10-20'},{activity_key:'api-error-logs',attempts:1,best_correct:1,total:3,mastered:false,last_at:'2026-10-21'},{activity_key:'retired-lab',attempts:5,best_correct:1,total:1,mastered:true,last_at:'2026-10-22'}];
 assert.deepEqual(aa.summarizeProgress(rows),{labs:11,started:2,mastered:1,attempts:3});
 const team=aa.teamProgress([...rows.map(r=>({...r,user_id:'a',display_name:'Ana'})),{...rows[1],user_id:'b',display_name:'Beto'}]);
 assert.deepEqual(team.map(p=>[p.name,p.mastered,p.attempts,p.last_at]),[['Ana',1,3,'2026-10-22'],['Beto',0,1,'2026-10-21']]);
});
test('route and RPC contract: server grade, idempotent request id, no score from the client',()=>{
 const route=fs.readFileSync('app/api/tool-labs/attempt/route.ts','utf8'),sql=fs.readFileSync('supabase/migrations/20261023090000_academic_activity_attempts.sql','utf8');
 assert.match(route,/gradeLabAttempt/);assert.match(route,/trustedWorkspaceMutation/);assert.match(route,/consumeRateLimit/);assert.doesNotMatch(route,/body\.(correct|score|results)/);
 assert.match(sql,/unique\(user_id,request_id\)/);assert.match(sql,/REQUEST_REUSED/);assert.doesNotMatch(sql,/\b(drop|delete)\b/i);
 assert.match(sql,/grant execute on function public\.record_activity_attempt\([^)]*\) to service_role/);
});
test('player posts to the server and no longer grades in the browser',()=>{
 const player=fs.readFileSync('app/components/tool-lab-player.tsx','utf8');assert.match(player,/\/api\/tool-labs\/attempt/);assert.doesNotMatch(player,/checkLab\(/);
});
