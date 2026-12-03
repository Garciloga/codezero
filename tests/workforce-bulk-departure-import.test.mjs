import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBulkDepartureSheet} from '../lib/workforce/bulk-departure-import.ts';
import {readSpreadsheet} from '../lib/spreadsheet-reader.ts';
import {xlsxTable} from '../lib/business-intelligence/export.mjs';

test('Excel rows retain physical row numbers and accept localized reasons',()=>{
 const result=parseBulkDepartureSheet([
  ['correo','motivo','sucesor_correo'],
  ['Ana@Example.test','Dejó la empresa','Jefa@Example.test'],
  [],
  ['Beto@Example.test','Cambio de función','']
 ]);
 assert.deepEqual(result.issues,[]);
 assert.deepEqual(result.rows,[
  {row:2,email:'ana@example.test',reason:'left_company',successorEmail:'jefa@example.test'},
  {row:4,email:'beto@example.test',reason:'role_change',successorEmail:null}
 ]);
});

test('duplicate, malformed and oversized batches cannot silently pass',()=>{
 const result=parseBulkDepartureSheet([['email','reason'],['a@example.test','other'],['A@EXAMPLE.TEST','other'],['bad','other'],['b@example.test','unknown']]);
 assert.deepEqual(result.issues,[{row:3,code:'DUPLICATE_EMAIL'},{row:4,code:'INVALID_EMAIL'},{row:5,code:'INVALID_REASON'}]);
 assert.equal(result.rows.length,1);
 assert.deepEqual(parseBulkDepartureSheet([['email','reason'],...Array.from({length:101},(_,i)=>[`p${i}@example.test`,'other'])]).issues,[{row:1,code:'BATCH_OVER_100'}]);
 assert.deepEqual(parseBulkDepartureSheet([['email','email'],['a@example.test','a@example.test']]).issues,[{row:1,code:'INVALID_HEADERS'}]);
});

test('a real Excel workbook reaches the same import preview with source rows',()=>{
 const workbook=xlsxTable([['correo','motivo','sucesor_correo'],['ana@example.test','Dejó la empresa','jefa@example.test']],{widths:[35,25,35]});
 const parsed=parseBulkDepartureSheet(readSpreadsheet(Buffer.from(workbook)));
 assert.deepEqual(parsed.issues,[]);
 assert.equal(parsed.rows[0].row,2);
 assert.equal(parsed.rows[0].successorEmail,'jefa@example.test');
});
