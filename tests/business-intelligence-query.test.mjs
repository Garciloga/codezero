import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBIQuery,BIQueryError} from '../lib/business-intelligence/query.mjs';
const now=new Date('2026-10-16T18:00:00Z');
test('UTC defaults are deterministic and produce 30 days',()=>{
 assert.deepEqual(parseBIQuery({},now),{from:'2026-09-17',to:'2026-10-16',segment:'all',mode:'simulated'});
});
test('valid explicit segments, leap day, live mode and 180-day bound',()=>{
 assert.deepEqual(parseBIQuery({from:'2024-02-29',to:'2024-03-01',segment:'team_1',mode:'live'},now),{
  from:'2024-02-29',to:'2024-03-01',segment:'team_1',mode:'live'
 });
});
test('array filters and repeated query keys fail without guessing',()=>{
 for(const bad of [{from:['2026-10-01','2026-10-02']},{mode:['live']},{segment:['all']},null,[]]){
  assert.throws(()=>parseBIQuery(bad,now),e=>e instanceof BIQueryError&&e.code==='INVALID_QUERY');
 }
});
test('invalid dates and windows are rejected as invalid periods',()=>{
 for(const filters of [
  {from:'2026-02-30',to:'2026-03-01'},
  {from:'2026-09-30',to:'2026-09-29'},
  {from:'2025-01-01',to:'2026-10-01'},
  {from:'2026-10-01',to:'INVALID'},
 ]){
  assert.throws(()=>parseBIQuery(filters,now),e=>e instanceof BIQueryError&&e.code==='INVALID_PERIOD');
 }
});
test('bad segments and invalid sources fail closed',()=>{
 for(const segment of ['ALL','north team','all;drop','área','x'.repeat(33)]){
  assert.throws(()=>parseBIQuery({segment},now),e=>e instanceof BIQueryError&&e.code==='INVALID_SEGMENT');
 }
 for(const mode of ['LIVE','none','=1']){
  assert.throws(()=>parseBIQuery({mode},now),e=>e instanceof BIQueryError&&e.code==='INVALID_SOURCE');
 }
});
test('limit filter lengths and invalid clocks',()=>{
 assert.throws(()=>parseBIQuery({from:'1'.repeat(65)},now),/INVALID_QUERY/);
 assert.throws(()=>parseBIQuery({},new Date(NaN)),/INVALID_CLOCK/);
});
