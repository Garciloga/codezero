import test from 'node:test';
import assert from 'node:assert/strict';
import {auditFeatureRepresentation} from '../scripts/lib/nara-feature-audit.mjs';
const sample=(values,label)=>({vector:{values},label});
const audit=(train,validation=[])=>auditFeatureRepresentation({train,validation,dimensions:3});
test('exact conflicting inputs give an explicit unavoidable error bound without changing labels',()=>{
 const rows=[sample([[0,1]],0),sample([[0,1]],1),sample([[0,1]],1),sample([[1,1]],0)],before=structuredClone(rows);
 const result=audit(rows);
 assert.equal(result.train.contradictoryVectors,1);assert.equal(result.train.minimumErrorsFromRepresentation,1);
 assert.equal(result.train.maximumCorrectFromRepresentation,3);assert.equal(result.train.exactInputAccuracyCeiling,0.75);
 assert.deepEqual(rows,before);assert.equal(result.trainingPerformed,false);assert.equal(result.labelsModified,false);
});
test('canonical sparse equality ignores order and explicit zero without rounding different vectors',()=>{
 const result=audit([sample([[2,0],[1,0.3],[0,1]],0),sample([[0,1],[1,0.3]],1),sample([[1,0.30000000001],[0,1]],0)]);
 assert.equal(result.train.uniqueVectors,2);assert.equal(result.train.minimumErrorsFromRepresentation,1);
});
test('cross-partition representation overlap is separate from label contradictions',()=>{
 const result=audit([sample([[0,1]],0)],[sample([[0,1]],1),sample([[0,1]],1),sample([[1,1]],1)]);
 assert.equal(result.crossPartition.sharedUniqueVectors,1);assert.equal(result.crossPartition.validationSamplesWithTrainingVector,2);
 assert.equal(result.crossPartition.sharedVectorsWithDifferentMajority,1);
 assert.equal(result.validation.minimumErrorsFromRepresentation,0);assert.equal(result.independentEvaluation,false);
});
test('invalid dimensions, labels and malformed or duplicate sparse inputs fail closed',()=>{
 for(const values of [[[3,1]],[[0,NaN]],[[0,Infinity]],[[0,-0.1]],[[0,1.1]],[[0,1],[0,0]],[[0]],[[0.5,1]]])
  assert.throws(()=>audit([sample(values,0)]),/INVALID_VECTOR/);
 assert.throws(()=>audit([sample([],2)]),/INVALID_SAMPLE/);
 assert.throws(()=>auditFeatureRepresentation({train:[],validation:[],dimensions:0}),/INVALID_DIMENSIONS/);
});
test('empty partitions have no fabricated percentage and output never copies arbitrary fields',()=>{
 const result=audit([]);assert.equal(result.train.exactInputAccuracyCeiling,null);
 const value=audit([{...sample([],1),user_id:'PRIVATE',question:'PRIVATE',session:'PRIVATE'}]);
 assert.ok(!JSON.stringify(value).includes('PRIVATE'));assert.equal(value.modelEvaluated,false);
});
