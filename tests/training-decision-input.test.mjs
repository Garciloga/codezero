import test from 'node:test';
import assert from 'node:assert/strict';
import {readTrainingDecisions} from '../lib/training-decision-input.ts';

const questions=[{options:['first','second','third']},{options:['yes','no']}];
const form=(a='0',b='1')=>{
  const f=new FormData();
  f.set('decision_0',a);
  f.set('decision_1',b);
  return f;
};
test('canonical answers use explicit indices without coercion',()=>{
  for(const [a,b] of [['0','1'],['1','0'],['2','1']]){
    const f=form(a,b);
    assert.deepEqual(readTrainingDecisions(f,questions),[Number(a),Number(b)]);
    assert.equal(f.get('decision_0'),a);
  }
});
test('missing, duplicate, out-of-range and noncanonical choices are rejected',()=>{
  for(const value of ['',' ','+0','-0','00','01','0.0','0e0','NaN','-1','3','9','9999999999999999999999',new File(['0'],'answer.txt')]){
    assert.equal(readTrainingDecisions(form(value),questions),null,String(value));
  }
  const missing=form();missing.delete('decision_1');
  assert.equal(readTrainingDecisions(missing,questions),null);
  const duplicate=form();duplicate.append('decision_0','2');
  assert.equal(readTrainingDecisions(duplicate,questions),null);
  const same=form();same.append('decision_0','0');
  assert.equal(readTrainingDecisions(same,questions),null);
});
test('invalid catalog choice ranges and malformed questions fail closed',()=>{
  for(const invalid of [null,undefined,{},[{options:null}], [{options:0}], [{options:[]}]]) {
    assert.equal(readTrainingDecisions(form(),invalid),null);
  }
  assert.deepEqual(readTrainingDecisions(new FormData(),[]),[]);
});
