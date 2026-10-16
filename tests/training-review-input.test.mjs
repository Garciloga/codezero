import test from 'node:test';
import assert from 'node:assert/strict';
import {readTrainingReviewControls} from '../lib/training-review-input.ts';

const feedback='Los resultados están comprobados con evidencia y deben revisarse con el colaborador.';
function form(fields={},repeat=[]) {
 const f=new FormData();
 for(const [key,value] of Object.entries({submission_id:'00000000-0000-4000-8000-000000000001',feedback,assistance:'guided',...fields})) {
   if(value!==undefined)f.set(key,value);
 }
 for(const [key,value] of repeat)f.append(key,value);
 return f;
}
test('direct review needs explicit reviewer evidence but does not silently approve a stage',()=>{
 const r=readTrainingReviewControls(form());
 assert.deepEqual(r,{submissionId:'00000000-0000-4000-8000-000000000001',expected:null,stage:null,decision:'approve',assistance:'guided',feedback,errors:[]});
 assert.equal(readTrainingReviewControls(form({decision:'approve'})),null);
 assert.equal(readTrainingReviewControls(form({decision:'request_changes'})),null);
});
test('staged review requires an explicit canonical stage and decision',()=>{
 for(const decision of ['approve','request_changes']) {
   const r=readTrainingReviewControls(form({stage:'0',decision,expected:''},[['errors','data_exposure']]));
   assert.equal(r?.stage,0);
   assert.equal(r?.decision,decision);
   assert.deepEqual(r?.errors,['data_exposure']);
 }
 assert.equal(readTrainingReviewControls(form({stage:'7',decision:'request_changes'}))?.stage,7);
 for(const stage of ['', ' ', '00','01','-0','+0','1.0','1e0','8','-1','NaN']) {
   assert.equal(readTrainingReviewControls(form({stage,decision:'approve'})),null,'stage '+JSON.stringify(stage));
 }
 for(const decision of [undefined,'','APPROVE','yes','denied']) {
   assert.equal(readTrainingReviewControls(form({stage:'0',decision})),null,'decision '+decision);
 }
});
test('cannot overwrite a signed decision with duplicated or file-based controls',()=>{
 for(const key of ['submission_id','feedback','assistance','expected','stage','decision']){
   const fields=key==='stage'||key==='decision'?{stage:'0',decision:'request_changes'}:{};
   if(key==='expected')fields.expected='00000000-0000-4000-8000-000000000002';
   const f=form(fields,[[key, key==='stage'?'1':'approve']]);
   assert.equal(readTrainingReviewControls(f),null,key);
 }
 const badFile=form({stage:new File(['0'],'stage.txt'),decision:'approve'});
 assert.equal(readTrainingReviewControls(badFile),null);
});
test('review feedback, assistance, and critical errors must be valid before RPC',()=>{
 for(const candidate of ['', 'Too short.', ' '.repeat(40), 'x'.repeat(6001)]){
  assert.equal(readTrainingReviewControls(form({feedback:candidate})),null);
 }
 for(const candidate of ['','recognition','other']){
  assert.equal(readTrainingReviewControls(form({assistance:candidate})),null);
 }
 assert.equal(readTrainingReviewControls(form({},[['errors','other']])),null);
 assert.equal(readTrainingReviewControls(form({},[['errors','data_exposure'],['errors','data_exposure']])),null);
 const accepted=readTrainingReviewControls(form({assistance:'independent'},[['errors','unauthorized_change'],['errors','unverified_closure']]));
 assert.equal(accepted?.assistance,'independent');
 assert.deepEqual(accepted?.errors,['unauthorized_change','unverified_closure']);
});
