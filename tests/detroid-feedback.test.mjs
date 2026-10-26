import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {feedbackCursor,validAcademicFeedback} from '../lib/detroid/academic-feedback.ts';
import {readFeedback} from '../lib/detroid/client.ts';
import {detroidFeedbackCopy} from '../lib/localization/detroid-feedback.ts';
const id='attempt-1',submission='44444444-4444-4444-8444-444444444444';
const receipt={submissionId:submission,attemptId:id,sourceRevision:3,reviewState:'reviewed',submittedAt:'2026-10-26T12:00:00Z',activityKey:'detroid-cs-am-renewal-adoption'};
const review={id:'55555555-5555-4555-8555-555555555555',reviewedAt:'2026-10-26T12:00:00.123456Z',source:'admin',feedback:'<script>unsafe()</script>\nIncluye una comprobación y su responsable.',assistance:'guided',criticalErrors:['unverified_closure'],rubricVersion:'competency-rubric-v1'};
const page={submissionId:submission,attemptId:id,sourceRevision:3,reviews:[review],nextCursor:null};
const require=createRequire(import.meta.url),exports={};
new Function('require','exports',ts.transpileModule(fs.readFileSync('app/components/detroid-feedback-records.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText)(require,exports);
const Records=exports.default;

test('feedback cursor retains microseconds and rejects malformed, duplicate or impossible values',()=>{
 const cursor=review.reviewedAt+'~'+review.id;
 assert.deepEqual(feedbackCursor(cursor),{at:review.reviewedAt,id:review.id});
 for(const bad of ['',cursor+'~extra','2026-02-30T12:00:00Z~'+review.id,'2026-10-26T25:00:00Z~'+review.id,'infinity~'+review.id,review.reviewedAt+'~bad'])assert.equal(feedbackCursor(bad),null);
 assert.equal(validAcademicFeedback(page,id),true);
 for(const value of [{...page,attemptId:'foreign'},{...page,reviews:[review,review]},{...page,reviews:[{...review,source:'self'}]},{...page,reviews:[{...review,reviewed_by:'private'}]},{...page,reviews:[{...review,criticalErrors:['unknown']}]},{...page,nextCursor:cursor},{...page,reviews:Array(11).fill(review)}])assert.equal(validAcademicFeedback(value,id),false);
});
test('reader uses private no-store GET, preserves cursor precision and binds submission and source revision',async()=>{
 const cursor=review.reviewedAt+'~'+review.id;
 const result=await readFeedback(id,3,receipt,cursor,undefined,async(url,init)=>{
  const parsed=new URL(url,'https://test');assert.equal(parsed.searchParams.get('before'),cursor);assert.equal(init.cache,'no-store');assert.equal(init.credentials,'same-origin');return Response.json({id,revision:4,feedback:page});
 });assert.deepEqual(result,page);
 for(const patch of [{feedback:{...page,submissionId:'66666666-6666-4666-8666-666666666666'}},{feedback:{...page,sourceRevision:2}},{feedback:null},{id:'foreign'},{revision:2}])await assert.rejects(readFeedback(id,3,receipt,null,undefined,async()=>Response.json({id,revision:3,feedback:page,...patch})));
});
test('failed or empty reviewed history never becomes pending; retry preserves the exact query',async()=>{
 const calls=[];let fail=true;
 const fetcher=async(url)=>{calls.push(url);if(fail){fail=false;return Response.json({}, {status:503});}return Response.json({id,revision:3,feedback:page});};
 await assert.rejects(readFeedback(id,3,receipt,null,undefined,fetcher),e=>e.problem==='retry');
 await readFeedback(id,3,receipt,null,undefined,fetcher);assert.equal(calls[0],calls[1]);
 await assert.rejects(readFeedback(id,3,receipt,null,undefined,async()=>Response.json({id,revision:3,feedback:{...page,reviews:[]}})),e=>e.problem==='retry');
 for(const status of [401,403,404])await assert.rejects(readFeedback(id,3,receipt,null,undefined,async()=>Response.json({}, {status})),e=>e.problem==='access');
 let called=false;await assert.rejects(readFeedback(id,3,receipt,'bad',undefined,async()=>{called=true;}),e=>e.problem==='invalid');assert.equal(called,false);
});
test('four locales present current versus historical reviews and escape human text without identifying the reviewer',()=>{
 for(const locale of ['es','en','pt','fr']){
  const t=detroidFeedbackCopy(locale),render=older=>renderToStaticMarkup(React.createElement(Records,{reviews:[review],older,locale,copy:t}));
  const latest=render(false),older=render(true);
  for(const text of [t.current,t.rubric,t.assistance,t.assistanceNames.guided,t.errorNames.unverified_closure,'&lt;script&gt;','2026-10-26T12:00:00.123456Z'])assert.ok(latest.includes(text),locale+': '+text);
  assert.ok(!latest.includes('<script>'));assert.ok(!latest.includes(review.id));assert.ok(!latest.includes('score'));assert.ok(older.includes(t.historical));assert.ok(!older.includes(t.current));
  const noErrors=renderToStaticMarkup(React.createElement(Records,{reviews:[{...review,feedback:null,criticalErrors:[]}],older:false,locale,copy:t}));assert.ok(noErrors.includes(t.noComment));assert.ok(noErrors.includes(t.noErrors));
 }
});
