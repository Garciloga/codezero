import test from 'node:test';
import assert from 'node:assert/strict';
import {hash} from '../scripts/lib/nara-neural-dataset.mjs';
import {explainConflictOrigins} from '../scripts/lib/nara-conflict-origins.mjs';
const row=(label,group='public-faq-a',values=[[0,1]])=>({label,group:hash(group),vector:{values}});
test('conflicts retain exact label frequencies and attribute base versus added query groups',()=>{
 const base=[row(0)],expanded=[...base,row(1,'public-faq-b'),row(1,'public-faq-b')];
 const result=explainConflictOrigins({base,expanded,recipes:[{name:'greeting',rows:expanded}]});
 assert.equal(result.contradictoryVectors,1);assert.equal(result.minimumErrors,1);
 assert.deepEqual(result.conflicts[0].labels,[1,2]);assert.equal(result.conflicts[0].origins.length,2);
 assert.equal(result.exactReconstruction,true);assert.equal(result.rowsRemoved,0);assert.equal(result.labelsChanged,false);
});
test('all recipe contributions must reconstruct the full expansion without double counting',()=>{
 const base=[row(0)],a=row(1,'public-faq-b'),b=row(0,'public-faq-c',[[1,1]]);
 const result=explainConflictOrigins({base,expanded:[...base,a,b],recipes:[{name:'greeting',rows:[...base,a]},{name:'thanks',rows:[...base,b]}]});
 assert.equal(result.addedRows,2);
 assert.throws(()=>explainConflictOrigins({base,expanded:[...base,a,b],recipes:[{name:'greeting',rows:[...base,a]}]}),/NONADDITIVE/);
 assert.throws(()=>explainConflictOrigins({base,expanded:[...base,a],recipes:[{name:'greeting',rows:[...base,a]},{name:'thanks',rows:[...base,a]}]}),/NONADDITIVE/);
});
test('removing or relabeling a base sample cannot masquerade as augmentation',()=>{
 const base=[row(0)];
 assert.throws(()=>explainConflictOrigins({base,expanded:[row(1)],recipes:[]}),/BASE_SAMPLE_REMOVED/);
 assert.throws(()=>explainConflictOrigins({base,expanded:base,recipes:[{name:'greeting',rows:[]}]}),/BASE_SAMPLE_REMOVED/);
});
test('noncanonical vectors, malformed rows and misleading recipe names fail closed',()=>{
 for(const sample of [row(2),row(0,'x',[[0,0]]),row(0,'x',[[1,1],[0,1]]),row(0,'x',[[0,NaN]]),row(0,'x',[[0,1,'extra']]),{...row(0),group:'private'}])
  assert.throws(()=>explainConflictOrigins({base:[sample],expanded:[],recipes:[]}));
 const base=[row(0)];assert.throws(()=>explainConflictOrigins({base,expanded:base,recipes:[{name:'base',rows:base}]}),/INVALID_RECIPE_NAME/);
});
test('explanation does not mutate rows or copy arbitrary identity fields',()=>{
 const base=[{...row(0),user_id:'PRIVATE',question:'PRIVATE'}],expanded=[...base,row(1)],recipes=[{name:'greeting',rows:expanded}];
 const before=structuredClone({base,expanded,recipes}),result=explainConflictOrigins({base,expanded,recipes});
 assert.deepEqual({base,expanded,recipes},before);assert.ok(!JSON.stringify(result).includes('PRIVATE'));
 assert.equal(result.trainingPerformed,false);
});
