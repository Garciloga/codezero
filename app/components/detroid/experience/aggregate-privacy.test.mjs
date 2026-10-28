import test from 'node:test';
import assert from 'node:assert/strict';
import {PRIVATE_CELL_THRESHOLD,publishableAggregateCounts} from './aggregate-privacy.ts';

test('threshold remains five',()=>assert.equal(PRIVATE_CELL_THRESHOLD,5));
test('five observed and five unobserved participants is publishable',()=>assert.equal(publishableAggregateCounts(5,10,10),true));
test('six of twelve in a single whole cohort is publishable',()=>assert.equal(publishableAggregateCounts(6,12,12),true));
test('zero through four in numerator are withheld even for large denominators',()=>{
 for(let n=0;n<5;n++)assert.equal(publishableAggregateCounts(n,20,20),false,n);
});
test('zero through four in complementary subgroup are withheld',()=>{
 for(let n=0;n<5;n++)assert.equal(publishableAggregateCounts(20-n,20,20),false,n);
});
test('cohorts smaller than ten cannot reveal both a positive and a negative group',()=>{
 for(let n=0;n<10;n++)assert.equal(publishableAggregateCounts(n,9,9),false,n);
});
test('exclusion of one through four from the population is protected',()=>{
 for(let excluded=1;excluded<5;excluded++)
  assert.equal(publishableAggregateCounts(5,10,10+excluded),false,excluded);
});
test('exclusion of five people may pass this local check',()=>assert.equal(publishableAggregateCounts(5,10,15),true));
test('denominator greater than population always fails',()=>assert.equal(publishableAggregateCounts(5,10,9),false));
test('numerator greater than denominator always fails',()=>assert.equal(publishableAggregateCounts(12,10,15),false));
test('non-integral, negative and non-finite counts always fail',()=>{
 for(const v of [null,undefined,NaN,Infinity,-1,1.5,Number.MAX_SAFE_INTEGER+1,'5'])
  assert.equal(publishableAggregateCounts(v,10,10),false,String(v));
});
test('the check never authorizes cross-query inferential release',()=>{
 // This may pass a single-cell check, but the SERVER still must check all
 // overlapping cohorts, time windows, filters and complementary cells.
 assert.equal(publishableAggregateCounts(8,16,16),true);
});
