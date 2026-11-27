import { deflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';

// Export only rows already authorized by the caller. No DB access here.
// Bounded synchronous rendering; larger requests must be partitioned by scope/date.
export const MAX_EXPORT_ROWS = 20000;
const MAX_COLS = 64;
const MAX_BYTES = 16 * 1024 * 1024;
const MAX_PDF_ROWS = 1500;
const clean = value => String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/gu, '');
const xml = s => clean(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
function validate(rows, max = MAX_EXPORT_ROWS) {
  if (!Array.isArray(rows) || !rows.length || rows.length - 1 > max) throw Error('EXPORT_ROW_LIMIT');
  const width = rows[0]?.length;
  if (!Number.isInteger(width) || width < 1 || width > MAX_COLS) throw Error('EXPORT_COLUMN_LIMIT');
  let bytes = 0;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== width) throw Error('EXPORT_INVALID_ROW');
    for (const cell of row) {
      const str = clean(cell);
      if (str.length > 32767) throw Error('EXPORT_CELL_LIMIT');
      bytes += Buffer.byteLength(str,'utf8') + 16;
      if (bytes > MAX_BYTES) throw Error('EXPORT_SIZE_LIMIT');
    }
  }
}
const crcTable = Uint32Array.from({length:256}, (_,i)=>{
  for(let j=0;j<8;j++) i=(i&1)?(0xedb88320^(i>>>1)):(i>>>1);
  return i>>>0;
});
function crc32(buf) {
  let c=0xffffffff;
  for(const b of buf)c=crcTable[(c^b)&255]^(c>>>8);
  return (c^0xffffffff)>>>0;
}
function zip(entries) {
  const chunks=[], directory=[]; let offset=0;
  for(const [name,value] of entries) {
    const n=Buffer.from(name), raw=Buffer.from(value), compressed=deflateRawSync(raw), crc=crc32(raw);
    const local=Buffer.alloc(30); local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(8,8);
    local.writeUInt16LE(33,12);local.writeUInt32LE(crc,14);local.writeUInt32LE(compressed.length,18);local.writeUInt32LE(raw.length,22);local.writeUInt16LE(n.length,26);
    const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(8,10);
    central.writeUInt16LE(33,14);central.writeUInt32LE(crc,16);central.writeUInt32LE(compressed.length,20);central.writeUInt32LE(raw.length,24);central.writeUInt16LE(n.length,28);central.writeUInt32LE(offset,42);
    chunks.push(local,n,compressed);directory.push(central,n);offset+=local.length+n.length+compressed.length;
  }
  const dir=Buffer.concat(directory), end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(dir.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...chunks,dir,end]);
}
function col(n) { let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s; }
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG='http://schemas.openxmlformats.org/package/2006/relationships';
const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
export function attendanceXlsx(rows, { dateColumns = [] } = {}) {
  validate(rows);
  const lines=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((value,j)=>{
    const ref=col(j)+(i+1);
    if(i===0)return '<c r="'+ref+'" s="1" t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
    if(dateColumns.includes(j) && typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value>='1900-03-01'){
      const date=new Date(value+'T00:00:00Z');
      const days=(date.getTime()-Date.UTC(1899,11,30))/86400000;
      if(Number.isInteger(days) && date.toISOString().slice(0,10)===value)return '<c r="'+ref+'" s="2"><v>'+days+'</v></c>';
    }
    if(typeof value==='number' && Number.isFinite(value))return '<c r="'+ref+'"><v>'+value+'</v></c>';
    // Explicit inline strings prevent formulas, preserve IDs and leading zeroes.
    return '<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
  }).join('')+'</row>').join('');
  const widths=rows[0].map((heading,i)=>{
    const width=Math.min(70,Math.max(14,clean(heading).length+3,...rows.slice(1,101).map(row=>clean(row[i]).length+2)));
    return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>';
  }).join('');
  const sheet=decl+'<worksheet xmlns="'+NS+'"><dimension ref="A1:'+col(rows[0].length-1)+rows.length+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+widths+'</cols><sheetData>'+lines+'</sheetData><autoFilter ref="A1:'+col(rows[0].length-1)+rows.length+'"/></worksheet>';
  if(Buffer.byteLength(sheet)>64*1024*1024)throw Error('EXPORT_SIZE_LIMIT');
  return zip([
    ['[Content_Types].xml',decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels',decl+'<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml',decl+'<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><sheets><sheet name="Asistencia" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels',decl+'<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+REL+'/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml',decl+'<styleSheet xmlns="'+NS+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF064E3B"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ['xl/worksheets/sheet1.xml',sheet],
  ]);
}
/** Detailed attendance PDF. The historical inspection renderer is separate. */
export async function attendanceDetailPdf(rows, title='Garciloga | Detalle de asistencia', details=[], {brand,signoffs=[]}={}) {
  validate(rows,MAX_PDF_ROWS);
  const singleLine=value=>clean(value).replace(/[\r\n\t]+/g,' ');
  const lines=details.map(text=>({text:singleLine(text),kind:'detail'}));
  if (brand) lines.unshift({text:'Empresa: '+singleLine(brand.organizationName),kind:'detail'});
  for (const [index,row] of rows.slice(1).entries()) {
    lines.push({text:'Registro '+(index+1),kind:'record'});
    for (const [column,value] of row.entries())
      lines.push({text:singleLine(rows[0][column])+': '+singleLine(value),kind:'field'});
    if (lines.length>40000) throw Error('EXPORT_PDF_PAGE_LIMIT');
  }
  if (rows.length===1) lines.push({text:'Sin registros en el periodo seleccionado.',kind:'detail'});
  if (signoffs.length) {
    lines.push({text:'Firmas y revisión del periodo',kind:'record'});
    lines.push(...signoffs.map(text=>({text:singleLine(text),kind:'field'})));
  }
  const {renderAttendancePdf}=await import('./attendance-detail-pdf.mjs');
  return renderAttendancePdf(lines,singleLine(title),rows.length-1,brand?.logo);
}
export function attendanceExportDigest(bytes){return createHash('sha256').update(bytes).digest('hex');}
