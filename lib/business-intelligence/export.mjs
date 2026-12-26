import {deflateRawSync} from 'node:zlib';

export function csvValue(input){
 if(typeof input==='number'&&(!Number.isFinite(input)||(Number.isInteger(input)&&!Number.isSafeInteger(input))))throw Error('INVALID_EXPORT_VALUE');
 const str=String(input??'');
 // Stop CSV/Excel formula injection, including leading whitespace/control characters.
 const needsText=typeof input==='number'&&Number.isSafeInteger(input)&&Math.abs(input)>=1e15;
 const numeric=typeof input==='number'&&Number.isFinite(input);
 const escaped=needsText||(!numeric&&/^[\s\u0000-\u001f]*[=+\-@]/.test(str))?"'"+str:str;
 return '"'+escaped.replace(/"/g,'""')+'"';
}
/** Detail rows keep source units: revenue_cents must never be mistaken for MXN pesos. */
export function detailTable(report){
 const units=new Map(report.measures.map(measure=>[measure.key,measure.unit]));
 const headers=['Dia UTC','Indicador','Segmento','Valor','Unidad','Fuente'];
 const rows=report.observations.map(row=>{
  const unit=units.get(row.metric);
  if(typeof unit!=='string'||!unit)throw Error('INVALID_EXPORT_METRIC');
  return [row.day,row.metric,row.segment,row.value,unit,report.source];
 });
 return {headers,rows};
}
export function csvReport(report){
 const {headers,rows}=detailTable(report);
 return '\uFEFF'+[headers,...rows].map(cells=>cells.map(csvValue).join(',')).join('\r\n')+'\r\n';
}
/** Executive report: comparable windows, explicit units, source provenance. */
export function summaryTable(report){
 const headers=['Periodo actual (UTC)','Periodo anterior (UTC)','Dominio','Indicador','Agregacion','Valor actual','Valor anterior','Cambio porcentual','Unidad','Fuente','Dias con datos','Dias esperados','Ultima observacion UTC','Dias anteriores con datos','Dias anteriores esperados','Ultima observacion anterior UTC','Estado comparacion'];
 const current=report.bounds.from+' / '+report.bounds.to;
 const previous=report.bounds.previousFrom+' / '+report.bounds.previousTo;
 const missing=value=>value===null?'Sin datos':value;
 const rows=report.measures.map(m=>[current,previous,m.domain,m.label,m.kind,missing(m.value),missing(m.previous),missing(m.changePct),m.unit,report.source,m.coveredDays,m.expectedDays,m.asOfDay,m.previousCoveredDays,m.previousExpectedDays,m.previousAsOfDay,m.comparisonStatus]);
 rows.push([current,previous,'usage','Adopcion diaria','ultimo dia',missing(report.adoption.value),missing(report.adoption.previous),missing(report.adoption.changePp),'puntos porcentuales',report.source,null,null,report.adoption.value===null?null:report.bounds.to,null,null,report.adoption.previous===null?null:report.bounds.previousTo,report.adoption.value===null?'missing_current':report.adoption.previous===null?'missing_previous':'valid']);
 return {headers,rows};
}
export function csvExecutiveSummary(report){
 const {headers,rows}=summaryTable(report);
 return '\uFEFF'+[headers,...rows].map(cells=>cells.map(csvValue).join(',')).join('\r\n')+'\r\n';
}
// XML 1.0 forbids control characters and unpaired UTF-16 surrogates.
// Sanitize before escaping so one bad external string cannot corrupt a ZIP workbook.
/** User-authorized daily aggregates: never reads individual observations.
 * These rows are safe for unapproved live segment detail because the server
 * authorizes the scope and restricts the source to organization totals. */
export function trendTable(report){
 const headers=['Dia UTC','Fuente',...report.measures.map(m=>m.label+' ['+m.unit+']'),'Adopcion diaria (%)'];
 const missing=value=>value===null||value===undefined?'Sin datos':value;
 const rows=report.trend.map(point=>[
  point.day,report.source,
  ...report.measures.map(m=>missing(point.values[m.key])),
  missing(point.adoptionRatePct)
 ]);
 return {headers,rows};
}
export function csvTrendReport(report){
 const {headers,rows}=trendTable(report);
 return '\uFEFF'+[headers,...rows].map(cells=>cells.map(csvValue).join(',')).join('\r\n')+'\r\n';
}
const xml=value=>String(value)
 .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu,'\uFFFD')
 .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
function crc32(buffer){
 let crc=0xffffffff;
 for(const byte of buffer){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 return (crc^0xffffffff)>>>0;
}
const asColumn=i=>{let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;};
/**
 * Deterministic cell representation. Excel numeric cells have a 15-digit
 * precision limit even when JS can represent the integer exactly.
 */
export function xlsxCell(value,ref){
 if(typeof value==='number'&&(!Number.isFinite(value)||(Number.isInteger(value)&&!Number.isSafeInteger(value))))throw Error('INVALID_EXPORT_VALUE');
 const numeric=typeof value==='number'&&(!Number.isInteger(value)||Math.abs(value)<1e15);
 return numeric
   ?'<c r="'+ref+'"><v>'+value+'</v></c>'
   :'<c r="'+ref+'" t="inlineStr"><is><t>'+xml(value??'')+'</t></is></c>';
}
/** Reusable single-sheet Excel writer. Callers provide only explicitly approved rows.
 * Existing BI exports reuse the same bytes and semantics as before this extraction. */
export function xlsxTable(records,{sheetName='Datos',widths=[]}={}){
 if(!Array.isArray(records)||!records.length||records.some(row=>!Array.isArray(row)))throw Error('INVALID_EXPORT_TABLE');
 const maxCols=records.reduce((n,row)=>Math.max(n,row.length),0);
 if(!maxCols||!Array.isArray(widths)||widths.length!==maxCols)throw Error('INVALID_EXPORT_WIDTHS');
 const sheetRows=records.map((cells,r)=>'<row r="'+(r+1)+'">'+cells.map((v,c)=>xlsxCell(v,asColumn(c)+(r+1))).join('')+'</row>').join('');
 const columns=widths.map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join('');
 const filterRef='A1:'+asColumn(maxCols-1)+records.length;
 const worksheet='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  +'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  +'<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
  +'<cols>'+columns+'</cols><sheetData>'+sheetRows+'</sheetData>'
  +'<autoFilter ref="'+filterRef+'"/></worksheet>';
 const files={
  '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  '_rels/.rels':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  'xl/workbook.xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="'+(xml(sheetName))+'" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/worksheets/sheet1.xml':worksheet
 };
 const local=[],central=[];let offset=0;
 for(const [name,content] of Object.entries(files)){
   const nameBytes=Buffer.from(name,'utf8'),raw=Buffer.from(content,'utf8'),compressed=deflateRawSync(raw),crc=crc32(raw);
   const header=Buffer.alloc(30);
   header.writeUInt32LE(0x04034b50,0);header.writeUInt16LE(20,4);header.writeUInt16LE(0,6);header.writeUInt16LE(8,8);
   header.writeUInt32LE(crc,14);header.writeUInt32LE(compressed.length,18);header.writeUInt32LE(raw.length,22);header.writeUInt16LE(nameBytes.length,26);
   local.push(header,nameBytes,compressed);
   const directory=Buffer.alloc(46);
   directory.writeUInt32LE(0x02014b50,0);directory.writeUInt16LE(20,4);directory.writeUInt16LE(20,6);directory.writeUInt16LE(8,10);
   directory.writeUInt32LE(crc,16);directory.writeUInt32LE(compressed.length,20);directory.writeUInt32LE(raw.length,24);directory.writeUInt16LE(nameBytes.length,28);
   directory.writeUInt32LE(offset,42);
   central.push(directory,nameBytes);
   offset+=header.length+nameBytes.length+compressed.length;
 }
 const center=Buffer.concat(central),end=Buffer.alloc(22);
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(central.length/2,8);end.writeUInt16LE(central.length/2,10);
 end.writeUInt32LE(center.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...local,center,end]);
}

export function xlsxReport(report,scope='detail'){
 if(scope!=='detail'&&scope!=='summary'&&scope!=='trend')throw Error('INVALID_EXPORT_SCOPE');
 const summary=scope==='summary'?summaryTable(report):scope==='trend'?trendTable(report):null;
 const records=summary?[summary.headers,...summary.rows]:(()=>{
  const detail=detailTable(report);
  return [detail.headers,...detail.rows];
 })();
 // Freeze the header row and provide useful widths/filtering in both exports.
 const widths=scope==='summary'
   ?[26,26,16,38,17,22,22,22,20,16,16,16,24,16,16,24,22]
   :scope==='trend'?[16,16,...report.measures.map(()=>23),22]
   :[16,30,24,22,18,16];
 return xlsxTable(records,{sheetName:scope==='summary'?'Resumen':scope==='trend'?'Tendencia':'Indicadores',widths});
}
