import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { attendanceXlsx, attendanceDetailPdf, attendanceExportDigest, MAX_EXPORT_ROWS } from '../lib/time-tracking/enterprise-export.mjs';

function unzip(buf) {
  const entries=new Map();let i=0;
  while(buf.readUInt32LE(i)===0x04034b50){
    const size=buf.readUInt32LE(i+18), len=buf.readUInt16LE(i+26),extra=buf.readUInt16LE(i+28);
    const name=buf.subarray(i+30,i+30+len).toString();
    const start=i+30+len+extra;
    entries.set(name,inflateRawSync(buf.subarray(start,start+size)).toString());
    i=start+size;
  }
  assert.equal(buf.readUInt32LE(i),0x02014b50);
  return entries;
}
test('native XLSX preserves IDs, numbers, XML and untrusted text without formulas',()=>{
  const x=attendanceXlsx([['ID','Nombre','Minutos','Nota'],['0001','García & <equipo>',480,'=HYPERLINK("bad")']]);
  const e=unzip(x),s=e.get('xl/worksheets/sheet1.xml');
  assert.equal(e.size,6);
  assert.match(s,/r="A2" t="inlineStr".*?0001/);
  assert.match(s,/García &amp; &lt;equipo&gt;/);
  assert.match(s,/<c r="C2"><v>480<\/v><\/c>/);
  assert.match(s,/=HYPERLINK/);
  assert.doesNotMatch(s,/<f(?:\s|>)/);
  assert.match(s,/autoFilter ref="A1:D2"/);
  assert.equal(attendanceExportDigest(x),attendanceExportDigest(attendanceXlsx([['ID','Nombre','Minutos','Nota'],['0001','García & <equipo>',480,'=HYPERLINK("bad")']])));
});
test('PDF includes late rows, escapes text and paginates without silent truncation',()=>{
  const rows=[['Empleado','Detalle'],...Array.from({length:100},(_,i)=>['EMP-'+i,i===99?'FINAL (revisión)':'Registro'])];
  const pdf=attendanceDetailPdf(rows).toString('latin1');
  assert.match(pdf,/^%PDF-1\.4/);
  assert.match(pdf,/EMP-99/);
  assert.ok(pdf.includes('FINAL \\(revisión\\)'));
  assert.ok(Number(pdf.match(/\/Count (\d+)/)[1])>1);
  const start=Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(start,start+4),'xref');
});
test('rejects oversized and malformed exports, never silently truncates',()=>{
  assert.throws(()=>attendanceXlsx([['a'],['b','c']]),/EXPORT_INVALID_ROW/);
  assert.throws(()=>attendanceXlsx([['a'],['x'.repeat(32768)]]),/EXPORT_CELL_LIMIT/);
  assert.throws(()=>attendanceXlsx(Array.from({length:MAX_EXPORT_ROWS+2},()=>['a'])),/EXPORT_ROW_LIMIT/);
  assert.throws(()=>attendanceDetailPdf(Array.from({length:1502},()=>['a'])),/EXPORT_ROW_LIMIT/);
});
test('zero data is explicit',()=>{
  assert.match(attendanceDetailPdf([['Empleado']]).toString('latin1'),/Sin registros/);
  assert.match(unzip(attendanceXlsx([['Empleado']])).get('xl/worksheets/sheet1.xml'),/A1:A1/);
});

test('formats Excel dates and rejects unsupported PDF characters explicitly',()=>{
  const xlsx=attendanceXlsx([['Fecha'],['2026-11-26']],{dateColumns:[0]});
  assert.match(unzip(xlsx).get('xl/worksheets/sheet1.xml'),/<c r="A2" s="2"><v>46352<\/v>/);
  assert.throws(()=>attendanceDetailPdf([['Empleado'],['李']]),/EXPORT_PDF_UNSUPPORTED_TEXT/);
});
