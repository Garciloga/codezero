import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectCorporateAuditTimeline as inspect} from '../lib/detroid/enterprise/audit-timeline.ts';
const at=s=>({at:s});
const start='2026-10-27T08:00:00.000Z';
const team=[at('2026-10-27T08:30:00.000Z'),at('2026-10-27T09:00:00.000Z'),at('2026-10-27T09:15:00.000Z')];
const evals=[at('2026-10-27T09:30:00.000Z'),at('2026-10-27T10:00:00.000Z')];
const result=(t=team,e=evals,p=start)=>inspect(p,t,e);
test('accepts published-to-create-to-close-to-review chronology',()=>assert.deepEqual(result(),{teamValid:true,evaluationValid:true}));
test('allows same instant across multiple events from one fixed clock',()=>assert.deepEqual(result(team.map(()=>at(start)),evals.map(()=>at(start))),{teamValid:true,evaluationValid:true}));
test('allows a pending assignment with no evaluation journal',()=>assert.deepEqual(result(team.slice(0,1),undefined),{teamValid:true,evaluationValid:true}));
test('rejects creation before editorial publication',()=>assert.deepEqual(result([at('2026-10-27T07:00:00.000Z')],null),{teamValid:false,evaluationValid:false}));
test('rejects a team decision timestamp preceding activation',()=>assert.equal(result([team[0],at('2026-10-27T08:29:00Z'),team[2]]).teamValid,false));
test('rejects closing before prior decision',()=>assert.equal(result([team[0],team[2],team[1]]).teamValid,false));
test('rejects evaluation submission before team closure',()=>assert.equal(result(team,[at('2026-10-27T09:00:00Z')]).evaluationValid,false));
test('rejects review timestamp preceding initial evaluation submission',()=>assert.equal(result(team,[evals[1],evals[0]]).evaluationValid,false));
test('rejects evaluation log with missing or non-UTC timestamp',()=>{for(const value of [undefined,'yesterday','2026-10-27T11:00:00+02:00'])assert.equal(result(team,[at(value)]).evaluationValid,false)});
test('rejects invalid calendar dates, including February 30',()=>assert.equal(result([at('2026-02-30T10:00:00Z')],null,'2026-02-01T10:00:00Z').teamValid,false));
test('rejects missing event and invalid journal container without throwing',()=>{assert.equal(result([null],null).teamValid,false);assert.equal(result('not-array',null).teamValid,false);assert.equal(result(team,{}).evaluationValid,false)});
test('rejects malformed publication timestamp',()=>assert.deepEqual(result(team,evals,'2026-13-01T00:00:00Z'),{teamValid:false,evaluationValid:false}));
test('accepts sparse journal checks when evaluation is absent',()=>assert.deepEqual(result(team,null),{teamValid:true,evaluationValid:true}));
test('validates fractional-second UTC instants up to milliseconds',()=>{assert.equal(result([at('2026-10-27T09:00:00.123Z')],null).teamValid,true);assert.equal(result([at('2026-10-27T09:00:00.12345Z')],null).teamValid,false)});


test('requires latest submission time to match its audit event',()=>{
 const submissions=[{participantId:'user_1',status:'reviewed',submittedAt:'2026-10-27T09:29:00.000Z',review:{reviewedAt:evals[1].at}}];
 const audit=[{...evals[0],participantId:'user_1',action:'submit'},{...evals[1],participantId:'user_1',action:'review'}];
 assert.equal(inspect(start,team,audit,submissions).evaluationValid,false);
});
test('requires latest human review timestamp to match its audit event',()=>{
 const audit=[{...evals[0],participantId:'user_1',action:'submit'},{...evals[1],participantId:'user_1',action:'review'}];
 const submissions=[{participantId:'user_1',status:'reviewed',submittedAt:evals[0].at,review:{reviewedAt:'2026-10-27T09:45:00.000Z'}}];
 assert.equal(inspect(start,team,audit,submissions).evaluationValid,false);
});
test('accepts actual matching latest submission and human review event times',()=>{
 const audit=[{...evals[0],participantId:'user_1',action:'submit'},{...evals[1],participantId:'user_1',action:'review'}];
 const submissions=[{participantId:'user_1',status:'reviewed',submittedAt:evals[0].at,review:{reviewedAt:evals[1].at}}];
 assert.equal(inspect(start,team,audit,submissions).evaluationValid,true);
});
test('accepts latest resubmission and needs_changes review timestamps',()=>{
 const audit=[
  {...evals[0],participantId:'user_1',action:'submit'},
  {...evals[1],participantId:'user_1',action:'review'},
  {at:'2026-10-27T10:10:00.000Z',participantId:'user_1',action:'submit'},
  {at:'2026-10-27T10:20:00.000Z',participantId:'user_1',action:'review'},
 ];
 const submissions=[{participantId:'user_1',status:'needs_changes',submittedAt:audit[2].at,review:{reviewedAt:audit[3].at}}];
 assert.equal(inspect(start,team,audit,submissions).evaluationValid,true);
});
test('accepts interleaved participants with independent latest times',()=>{
 const audit=[
  {...evals[0],participantId:'user_1',action:'submit'},
  {at:'2026-10-27T09:35:00.000Z',participantId:'user_2',action:'submit'},
  {...evals[1],participantId:'user_1',action:'review'},
 ];
 const submissions=[
  {participantId:'user_1',status:'reviewed',submittedAt:audit[0].at,review:{reviewedAt:audit[2].at}},
  {participantId:'user_2',status:'submitted',submittedAt:audit[1].at,review:null},
 ];
 assert.equal(inspect(start,team,audit,submissions).evaluationValid,true);
});
test('blocks an orphan participant, duplicate rows and malformed review fields',()=>{
 const audit=[{...evals[0],participantId:'user_1',action:'submit'}];
 const good={participantId:'user_1',status:'submitted',submittedAt:evals[0].at,review:null};
 assert.equal(inspect(start,team,audit,[good,{...good}]).evaluationValid,false);
 assert.equal(inspect(start,team,audit,[{...good,participantId:'user_2'}]).evaluationValid,false);
 const review=[audit[0],{...evals[1],participantId:'user_1',action:'review'}];
 assert.equal(inspect(start,team,review,[{...good,status:'reviewed',review:{}}]).evaluationValid,false);
});
test('rejects forged review timing in otherwise ordered equal-instant journals',()=>{
 const allAt='2026-10-27T09:00:00.000Z';
 const timeline=team.map(x=>({...x,at:allAt}));
 const audit=[{at:allAt,participantId:'user_1',action:'submit'},{at:allAt,participantId:'user_1',action:'review'}];
 assert.equal(inspect(start,timeline,audit,[{participantId:'user_1',status:'reviewed',submittedAt:allAt,review:{reviewedAt:'2026-10-27T09:01:00.000Z'}}]).evaluationValid,false);
});


test('rejects explicit empty evaluation audit and empty submissions',()=>{
 assert.equal(inspect(start,team,[],[]).evaluationValid,false);
});
test('rejects explicit submissions when evaluation audit is missing',()=>{
 assert.equal(inspect(start,team,undefined,[{participantId:'user_1',status:'submitted',submittedAt:evals[0].at,review:null}]).evaluationValid,false);
 assert.equal(inspect(start,team,null,[{participantId:'user_1',status:'submitted',submittedAt:evals[0].at,review:null}]).evaluationValid,false);
});
test('does not reject pending assignment when evaluation is genuinely absent',()=>{
 assert.deepEqual(inspect(start,team,undefined,undefined),{teamValid:true,evaluationValid:true});
});
