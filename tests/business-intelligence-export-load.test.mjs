import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateRawSync} from 'node:zlib';
import {csvReport,xlsxReport} from '../lib/business-intelligence/export.mjs';

// Explicit BI-only upper-bound fixture. The metric/day/segment combinations
// are unique and contain no customer data.
const start=Date.parse('2026-09-01T00:00:00.000Z');
const observations=Array.from({length:30_000},(_,index)=>({
 day:new Date(start+(index%30)*86_400_000).toISOString().slice(0,10),
 metric:'activity_events',
 segment:'segment_'+Math.floor(index/30),
 value:index%12
}));
const report={
 source:'simulated',
 bounds:{from:'2026-09-01',to:'2026-09-30',previousFrom:'2026-08-02',previousTo:'2026-08-31'},
 // The detail exporter labels each row with its measure unit.
 observations,measures:[{key:'activity_events',unit:'events'}],adoption:{value:null,previous:null,changePp:null}
};
function entries(buffer){
 const results={};let offset=0;
 while(offset<buffer.length-22&&buffer.readUInt32LE(offset)===0x04034b50){
  const compressed=buffer.readUInt32LE(offset+18);
  const nameLength=buffer.readUInt16LE(offset+26);
  const extraLength=buffer.readUInt16LE(offset+28);
  const name=buffer.subarray(offset+30,offset+30+nameLength).toString('utf8');
  const begin=offset+30+nameLength+extraLength;
  assert.ok(compressed>=0&&begin+compressed<=buffer.length);
  results[name]=inflateRawSync(buffer.subarray(begin,begin+compressed)).toString('utf8');
  offset=begin+compressed;
 }
 assert.equal(buffer.readUInt32LE(buffer.length-22),0x06054b50);
 return results;
}
test('BI exports all 30,000 records without truncation',()=>{
 const csv=csvReport(report);
 assert.ok(csv.startsWith('\uFEFF'));
 assert.equal(csv.split('\r\n').length-2,observations.length);
 const book=xlsxReport(report,'detail');
 const zip=entries(book);
 assert.equal(Object.keys(zip).length,5);
 assert.equal((zip['xl/worksheets/sheet1.xml'].match(/<row r=/g)??[]).length,30_001);
 assert.match(zip['xl/worksheets/sheet1.xml'],/segment_999/);
 assert.match(zip['xl/worksheets/sheet1.xml'],/<v>11<\/v>/);
});
test('BI XLSX remains valid when exporting a summary without raw rows',()=>{
 const zip=entries(xlsxReport(report,'summary'));
 assert.match(zip['xl/workbook.xml'],/Resumen/);
 assert.ok(!zip['xl/worksheets/sheet1.xml'].includes('segment_999'));
});
