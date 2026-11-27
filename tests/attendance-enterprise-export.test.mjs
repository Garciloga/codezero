import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
const poppler = spawnSync("pdftotext",["-v"]).status===0;
const extract = bytes => {
  const directory=mkdtempSync(join(tmpdir(),"attendance-pdf-"));
  try {
    const filename=join(directory,"report.pdf");
    writeFileSync(filename,bytes);
    const result=spawnSync("pdftotext",[filename,"-"],{encoding:"utf8",timeout:5000});
    assert.equal(result.status,0,result.stderr);
    return result.stdout;
  } finally {
    rmSync(directory,{recursive:true,force:true});
  }
};
test('PDF includes late rows and Unicode, and paginates without truncation',{skip:!poppler},async()=>{
  const rows=[['Empleado','Detalle'],...Array.from({length:100},(_,i)=>['EMP-'+i,i===99?'FINAL (revisión) 李 Ω Кирилл':'Registro'])];
  const bytes=await attendanceDetailPdf(rows);
  assert.match(bytes.toString('latin1'),/^%PDF-/);
  const text=extract(bytes);
  assert.match(text,/EMP-99/);
  assert.match(text,/FINAL \(revisión\) 李 Ω Кирилл/);
  assert.match(text,/Página 2 \/ /);
});
test('rejects oversized and malformed exports, never silently truncates',async()=>{
  assert.throws(()=>attendanceXlsx([['a'],['b','c']]),/EXPORT_INVALID_ROW/);
  assert.throws(()=>attendanceXlsx([['a'],['x'.repeat(32768)]]),/EXPORT_CELL_LIMIT/);
  assert.throws(()=>attendanceXlsx(Array.from({length:MAX_EXPORT_ROWS+2},()=>['a'])),/EXPORT_ROW_LIMIT/);
  await assert.rejects(attendanceDetailPdf(Array.from({length:1502},()=>['a'])),/EXPORT_ROW_LIMIT/);
});
test('zero data is explicit',async()=>{
  const pdf=await attendanceDetailPdf([['Empleado']]);
  assert.match(pdf.toString('latin1'),/^%PDF-/);
  if(poppler)assert.match(extract(pdf),/Sin registros/);
  assert.match(unzip(attendanceXlsx([['Empleado']])).get('xl/worksheets/sheet1.xml'),/A1:A1/);
});

test('formats Excel dates and rejects unsupported PDF characters explicitly',async()=>{
  const xlsx=attendanceXlsx([['Fecha'],['2026-11-26']],{dateColumns:[0]});
  assert.match(unzip(xlsx).get('xl/worksheets/sheet1.xml'),/<c r="A2" s="2"><v>46352<\/v>/);
  await assert.rejects(attendanceDetailPdf([['Empleado'],['🛸']]),/EXPORT_PDF_UNSUPPORTED_TEXT/);
});

test('loads only the authorized company branding and embeds the resulting logo',async()=>{
  const [{loadAttendancePdfBrand},{default:sharp}]=await Promise.all([
    import('../lib/time-tracking/attendance-pdf-brand.mjs'),import('sharp'),
  ]);
  const org='00000000-0000-4000-8000-000000000001';
  const version='00000000-0000-4000-8000-000000000002';
  const webp=await sharp({create:{width:64,height:20,channels:3,background:'#064E3B'}}).webp().toBuffer();
  let logoVersion=version;
  const paths=[];
  const admin={
    from(table) {
      assert.equal(table,'organizations');
      return {select:()=>({eq:(key,value)=>{
        assert.deepEqual([key,value],['id',org]);
        return {maybeSingle:async()=>({data:{name:'Empresa sintética',logo_version:logoVersion}})};
      }})};
    },
    storage:{from(bucket){
      assert.equal(bucket,'company-brand');
      return {download:async path=>{paths.push(path);return {data:new Blob([webp])};}};
    }},
  };
  const brand=await loadAttendancePdfBrand(admin,org);
  assert.deepEqual(paths,[org+'/logo-'+version+'.webp']);
  const pdf=await attendanceDetailPdf([['Empleado'],['Ana']],undefined,[],{brand,signoffs:['Espacio de firma: __________']});
  assert.match(pdf.toString('latin1'),/\/Subtype \/Image/);
  if(poppler) {
    const text=extract(pdf);
    assert.match(text,/Empresa: Empresa sintética/);
    assert.match(text,/Espacio de firma/);
  }
  logoVersion=null;
  assert.deepEqual(await loadAttendancePdfBrand(admin,org),{organizationName:'Empresa sintética'});
  logoVersion='../other';
  await assert.rejects(loadAttendancePdfBrand(admin,org),/ATTENDANCE_PDF_BRAND_UNAVAILABLE/);
  assert.equal(paths.length,1);
});
