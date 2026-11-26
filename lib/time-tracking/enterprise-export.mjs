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
const winAnsiExtra = Array.from('€\u0000‚ƒ„…†‡ˆ‰Š‹Œ\u0000Ž\u0000\u0000‘’“”•–—˜™š›œ\u0000žŸ');
function pdfText(value) {
  return Array.from(clean(value).normalize('NFC').replace(/[\r\n\t]/g,' '), char => {
    const code = char.codePointAt(0);
    if ((code >= 32 && code <= 126) || (code >= 160 && code <= 255)) {
      return char.replace(/[\\()]/g, '\\$&');
    }
    const extra = winAnsiExtra.indexOf(char);
    if (extra < 0) throw Error('EXPORT_PDF_UNSUPPORTED_TEXT');
    return String.fromCharCode(128+extra);
  }).join('');
}
// A detailed PDF, not an inspection summary. Every row included; long fields wrap.
export function attendanceDetailPdf(rows, title='Garciloga | Detalle de asistencia', details=[]) {
  validate(rows,MAX_PDF_ROWS);
  const wrap=s=>{const x=clean(s).replace(/\r\n|\r|\n/g,' ');return x.match(/[\s\S]{1,86}/gu)??[''];};
  const titleLines=wrap(title);
  const lines=details.length ? [...details.flatMap(wrap), ''] : [];
  if(titleLines.length>2 || lines.length>40000)throw Error('EXPORT_PDF_PAGE_LIMIT');
  for(let i=1;i<rows.length;i++){
    lines.push('Registro '+i);
    for(let j=0;j<rows[0].length;j++)lines.push(...wrap(clean(rows[0][j])+': '+clean(rows[i][j])));
    lines.push('');
    if(lines.length>40000)throw Error('EXPORT_PDF_PAGE_LIMIT');
  }
  if(rows.length===1)lines.push('Sin registros en el periodo seleccionado.');
  const pages=[];for(let i=0;i<lines.length;i+=48)pages.push(lines.slice(i,i+48));
  const objs=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'];
  const kids=[];
  for(let i=0;i<pages.length;i++){
    const page=objs.length+1; kids.push(page);
    objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(page+1)+' 0 R >>');
    const header=[...titleLines,'Pagina '+(i+1)+' / '+pages.length+' | Registros: '+(rows.length-1),''];
    const stream='BT /F1 9 Tf 40 802 Td 14 TL '+[...header,...pages[i]].map(s=>'('+pdfText(s)+') Tj T*').join('\n')+' ET';
    objs.push('<< /Length '+Buffer.byteLength(stream,'latin1')+' >>\nstream\n'+stream+'\nendstream');
  }
  objs[1]='<< /Type /Pages /Kids ['+kids.map(x=>x+' 0 R').join(' ')+'] /Count '+kids.length+' >>';
  const parts=['%PDF-1.4\n'];const offsets=[0];let pos=Buffer.byteLength(parts[0],'latin1');
  for(let i=0;i<objs.length;i++){offsets.push(pos);const obj=(i+1)+' 0 obj\n'+objs[i]+'\nendobj\n';parts.push(obj);pos+=Buffer.byteLength(obj,'latin1');}
  parts.push('xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(objs.length+1)+' /Root 1 0 R >>\nstartxref\n'+pos+'\n%%EOF');
  return Buffer.from(parts.join(''),'latin1');
}
export function attendanceExportDigest(bytes){return createHash('sha256').update(bytes).digest('hex');}
