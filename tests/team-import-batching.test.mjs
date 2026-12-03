import test from 'node:test';
import assert from 'node:assert/strict';
import {readSpreadsheet,SpreadsheetError} from '../lib/spreadsheet-reader.ts';
import {previewTeamImport} from '../lib/team-import.ts';
import {writeSpreadsheet} from '../lib/spreadsheet-writer.mjs';
import {importRowsForChunk,importChunkHash,importChunkRequestId,importChunkReceiptFingerprint} from '../lib/team-import-batching.ts';

const context={memberEmails:[],pendingEmails:[],teams:[],managerEmails:[],available:6000};
const csv=n=>'correo,nombre\n'+Array.from({length:n},(_,i)=>`p${i}@example.com,Persona ${i}`).join('\n');

test('5000-row CSV previews completely and 5001 rows fail explicitly',()=>{
 const sheet=readSpreadsheet(Buffer.from(csv(5000)));
 const preview=previewTeamImport(sheet,context);
 assert.equal(preview.rows.length,5000);
 assert.equal(preview.rows[4999].row,5001);
 assert.throws(()=>readSpreadsheet(Buffer.from(csv(5001))),SpreadsheetError);
});

test('blank lines keep source row numbers in CSV errors',()=>{
 const sheet=readSpreadsheet(Buffer.from('correo,nombre\nvalid@example.com,Ana\n\n,sin correo'));
 assert.equal(sheet.length,4);
 assert.deepEqual(previewTeamImport(sheet,context).issues.map(issue=>issue.row),[4]);
});

test('oversized cells and extra columns are rejected instead of truncated',()=>{
 assert.throws(()=>readSpreadsheet(Buffer.from(`correo,nombre\na@example.com,${'x'.repeat(301)}`)),/CELL_TOO_LONG/);
 assert.throws(()=>readSpreadsheet(Buffer.from('correo,'+Array(20).fill('extra').join(','))),/TOO_MANY_COLUMNS/);
 const xlsx=Buffer.from(writeSpreadsheet([['correo','nombre'],['a@example.com','Ana']]));
 const cell=xlsx.indexOf(Buffer.from('r="B2"'));
 assert.ok(cell>0);
 xlsx.write('r="U2"',cell,'utf8');
 assert.throws(()=>readSpreadsheet(xlsx),/TOO_MANY_COLUMNS/);
});

test('XLSX row references preserve physical row numbers',()=>{
 const xlsx=Buffer.from(writeSpreadsheet([['correo','nombre'],['a@example.com','Ana'],['','Sin correo']]));
 const row=xlsx.indexOf(Buffer.from('<row r="3">'));
 assert.ok(row>0);
 xlsx.write('<row r="4">',row,'utf8');
 assert.deepEqual(previewTeamImport(readSpreadsheet(xlsx),context).issues.map(issue=>issue.row),[4]);
});

test('5000-row XLSX previews completely without truncating the last person',()=>{
 const rows=[['correo','nombre'],...Array.from({length:5000},(_,i)=>[`p${i}@example.com`,`Persona ${i}`])];
 const sheet=readSpreadsheet(writeSpreadsheet(rows,{maxRows:5001}));
 assert.equal(sheet.length,5001);
 assert.equal(previewTeamImport(sheet,context).rows.at(-1)?.email,'p4999@example.com');
});

test('ten stable 500-row chunks retain spreadsheet row identity across retries',()=>{
 const rows=previewTeamImport(readSpreadsheet(Buffer.from(csv(5000))),context).rows;
 const chunks=Array.from({length:10},(_,i)=>importRowsForChunk(rows,i));
 assert.deepEqual(chunks.map(x=>x.length),Array(10).fill(500));
 assert.deepEqual(chunks.flat().map(x=>x.row),rows.map(x=>x.row));
 const request='11111111-1111-4111-8111-111111111111';
 const ids=chunks.map((_,i)=>importChunkRequestId(request,i));
 assert.equal(new Set(ids).size,10);
 assert.match(ids[0],/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 assert.equal(importChunkRequestId(request,0),ids[0]);
 const hash=importChunkHash(chunks[0]);
 assert.notEqual(hash,importChunkHash([{...chunks[0][0],email:'changed@example.com'},...chunks[0].slice(1)]));
 assert.equal(importChunkReceiptFingerprint('a'.repeat(64),hash),importChunkReceiptFingerprint('a'.repeat(64),hash));
 assert.notEqual(importChunkReceiptFingerprint('a'.repeat(64),hash),importChunkReceiptFingerprint('b'.repeat(64),hash));
 const pending=chunks[0].map(row=>row.email);
 const later=previewTeamImport(readSpreadsheet(Buffer.from(csv(5000))),{...context,pendingEmails:pending});
 assert.equal(importChunkHash(importRowsForChunk(later.rows,1)),importChunkHash(chunks[1]),'staging the first chunk must not shift the second');
});

test('the full error workbook can exceed the normal 1000-row export bound',()=>{
 const rows=[['fila','campo','error','explicación'],...Array.from({length:5000},(_,i)=>[String(i+2),'correo','INVALID_EMAIL','Correo inválido.'])];
 assert.throws(()=>writeSpreadsheet(rows),/INVALID_SHEET/);
 assert.ok(writeSpreadsheet(rows,{maxRows:30001}).length>1000);
});
