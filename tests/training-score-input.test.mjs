import test from 'node:test';
import assert from 'node:assert/strict';
import {readTrainingScores} from '../lib/training-score-input.ts';

const rubric=['communication','diagnosis'];
function form(a='0',b='4') {const f=new FormData();f.set('score_communication',a);f.set('score_diagnosis',b);return f;}
test('rubric preserves legitimate zero and maximum choices without altering the form',()=>{
 const f=form();assert.deepEqual(readTrainingScores(f,rubric),{communication:0,diagnosis:4});
 assert.equal(f.get('score_communication'),'0');
});
test('missing, file, fractional, whitespace and duplicate choices never become grades',()=>{
 for(const value of ['', ' ', '\n', '+1', '1.0', '1e0', '-0', 'NaN', '5', '-1', new File(['0'],'rubric.txt')]) {
  assert.equal(readTrainingScores(form(value),rubric),null);
 }
 const missing=form();missing.delete('score_communication');assert.equal(readTrainingScores(missing,rubric),null);
 const duplicate=form();duplicate.append('score_communication','0');assert.equal(readTrainingScores(duplicate,rubric),null);
});
test('malformed competency catalogs cannot bypass rubric validation',()=>{
 for(const keys of [null,{},[],['communication','communication'],['__proto__'],['toString'],['unknown'],[3],['communication','diagnosis','data','planning']])assert.equal(readTrainingScores(form(),keys),null);
});
test('rubric accepts each displayed integer and only uses requested competencies',()=>{
 for(const value of ['0','1','2','3','4'])assert.deepEqual(readTrainingScores(form(value),['communication']),{communication:Number(value)});
});
