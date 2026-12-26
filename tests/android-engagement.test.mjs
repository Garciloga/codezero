import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POSITION_PROGRAMS} from '../lib/position-curriculum.ts';
import {downloadableLessons,offlineSubmission,submissionConflict} from '../lib/android-engagement.ts';
const program=POSITION_PROGRAMS.customer_success;
const progress={passed:new Set(),projects:new Set(),completed:new Set(),attempted:new Set(),pendingReview:new Set(),entitled:true};
const lessons=()=>downloadableLessons(program,progress,'es',{});
const input=()=>({accountId:'00000000-0000-4000-8000-000000000001',position:program.key,requestId:'00000000-0000-4000-8000-000000000002',item:lessons()[0].key,contentRevision:lessons()[0].contentRevision,baseRevision:'none',answers:[0,1],draft:'evidencia '.repeat(20)});
test('download reuses entitlement and prerequisite gates and excludes answer keys and exams',()=>{
 assert.ok(lessons().length>0);
 assert.ok(lessons().every(l=>program.lessons.find(i=>i.key===l.key).level===1));
 assert.deepEqual(downloadableLessons(program,{...progress,entitled:false},'es',{}),[]);
 assert.ok(lessons().every(l=>l.questions.every(q=>Object.keys(q).sort().join(',')==='options,prompt')));
 assert.ok(!JSON.stringify(lessons()).includes('correct'));
});
test('ES and EN share a content revision; updated work has a distinct base revision',()=>{
 const en=downloadableLessons(program,progress,'en',{[lessons()[0].key]:'another-submission'});
 assert.equal(en[0].contentRevision,lessons()[0].contentRevision);
 assert.equal(en[0].baseRevision,'another-submission');
 assert.notEqual(en[0].title,lessons()[0].title);
});
test('malformed, oversized and extra-field submissions cannot enter the sync flow',()=>{
 assert.deepEqual(offlineSubmission(input()),input());
 for(const invalid of [{...input(),grade:100},{...input(),draft:'short'},{...input(),draft:'x'.repeat(24001)},{...input(),answers:[-1]},{...input(),requestId:'../other'},{...input(),contentRevision:'old'}])assert.equal(offlineSubmission(invalid),null);
});
test('reconnect integration preserves another device work and only replays identical requests',()=>{
 const queue=[input()];const received=[];
 const deliver=(lesson,prior)=>{
  const item=offlineSubmission(queue[0]);assert.ok(item);
  const conflict=submissionConflict(item,lesson,program.key,prior);
  if(conflict)return {status:409,error:conflict};
  received.push(item.requestId);queue.shift();return {status:200};
 };
 assert.equal(deliver({...lessons()[0],baseRevision:'newer'}).error,'NEWER_SERVER_WORK');
 assert.equal(queue.length,1);assert.equal(received.length,0);
 const p={key:input().item,answers:input().answers,draft:input().draft,assistance:'guided'};
 assert.equal(deliver({...lessons()[0],baseRevision:'newer'},p).status,200);
 assert.equal(queue.length,0);assert.equal(received.length,1);
 assert.equal(submissionConflict(input(),lessons()[0],program.key,{...p,draft:'different'}),'REQUEST_CONFLICT');
 assert.equal(submissionConflict(input(),lessons()[0],program.key,{...p,assistance:'recognition'}),null);
 assert.equal(submissionConflict(input(),lessons()[0],'another-role'),'POSITION_CHANGED');
 assert.equal(submissionConflict(input(),{...lessons()[0],contentRevision:'changed'},program.key),'CONTENT_CHANGED');
});
