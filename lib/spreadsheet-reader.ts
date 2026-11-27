import {inflateRawSync} from 'node:zlib';
/** Minimal, bounded reader for the first worksheet of an .xlsx file or a CSV file.
 * No dependency, no formulas, no macros: only cell values are read. Limits guard
 * against oversized uploads and zip bombs before anything is inflated. */
export const SPREADSHEET_LIMITS={fileBytes:6*1024*1024,entryBytes:24*1024*1024,rows:5000,columns:20,cellChars:300} as const;
export type SheetRows=string[][];
export class SpreadsheetError extends Error{}

type Entry={name:string;method:number;compressed:number;size:number;offset:number};
function zipEntries(buf:Buffer):Map<string,Entry>{
 // End of central directory: signature 0x06054b50, searched from the end (comment ≤ 64 KiB).
 let eocd=-1;for(let i=buf.length-22;i>=Math.max(0,buf.length-22-65535);i--)if(buf.readUInt32LE(i)===0x06054b50){eocd=i;break;}
 if(eocd<0)throw new SpreadsheetError('NOT_XLSX');
 const count=buf.readUInt16LE(eocd+10),start=buf.readUInt32LE(eocd+16);
 if(count>2000||start>=buf.length)throw new SpreadsheetError('NOT_XLSX');
 const entries=new Map<string,Entry>();let p=start;
 for(let i=0;i<count;i++){
  if(p+46>buf.length||buf.readUInt32LE(p)!==0x02014b50)throw new SpreadsheetError('NOT_XLSX');
  const flags=buf.readUInt16LE(p+8),method=buf.readUInt16LE(p+10),compressed=buf.readUInt32LE(p+20),size=buf.readUInt32LE(p+24),nameLen=buf.readUInt16LE(p+28),extraLen=buf.readUInt16LE(p+30),commentLen=buf.readUInt16LE(p+32),offset=buf.readUInt32LE(p+42);
  if(flags&1)throw new SpreadsheetError('ENCRYPTED');
  const name=buf.toString('utf8',p+46,p+46+nameLen);entries.set(name,{name,method,compressed,size,offset});p+=46+nameLen+extraLen+commentLen;
 }
 return entries;
}
function readEntry(buf:Buffer,entry:Entry|undefined):string|null{
 if(!entry)return null;
 if(entry.size>SPREADSHEET_LIMITS.entryBytes||entry.compressed>buf.length)throw new SpreadsheetError('TOO_LARGE');
 const p=entry.offset;if(p+30>buf.length||buf.readUInt32LE(p)!==0x04034b50)throw new SpreadsheetError('NOT_XLSX');
 const data=buf.subarray(p+30+buf.readUInt16LE(p+26)+buf.readUInt16LE(p+28)).subarray(0,entry.compressed);
 let out:Buffer;
 if(entry.method===0)out=data;
 else if(entry.method===8)out=inflateRawSync(data,{maxOutputLength:SPREADSHEET_LIMITS.entryBytes});
 else throw new SpreadsheetError('UNSUPPORTED_COMPRESSION');
 return out.toString('utf8');
}
const decode=(s:string)=>s.replace(/&(lt|gt|quot|apos|amp|#(\d+)|#x([0-9a-f]+));/gi,(_,n:string,d?:string,h?:string)=>d?String.fromCodePoint(Number(d)):h?String.fromCodePoint(parseInt(h,16)):({lt:'<',gt:'>',quot:'"',apos:"'",amp:'&'} as Record<string,string>)[n.toLowerCase()]);
const textOf=(xml:string)=>[...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>decode(m[1])).join('');
function columnIndex(ref:string){let n=0;for(const ch of ref.replace(/\d+$/,''))n=n*26+ch.charCodeAt(0)-64;return n-1;}
const clean=(value:string)=>{const text=value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim();if(text.length>SPREADSHEET_LIMITS.cellChars)throw new SpreadsheetError('CELL_TOO_LONG');return text;};

export function readXlsx(buf:Buffer):SheetRows{
 if(buf.length>SPREADSHEET_LIMITS.fileBytes)throw new SpreadsheetError('TOO_LARGE');
 const entries=zipEntries(buf);
 const workbook=readEntry(buf,entries.get('xl/workbook.xml'));if(!workbook)throw new SpreadsheetError('NOT_XLSX');
 const firstSheet=workbook.match(/<sheet\b[^>]*\br:id="([^"]+)"/)?.[1];
 const rels=readEntry(buf,entries.get('xl/_rels/workbook.xml.rels'))??'';
 const target=[...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m=>m[0]).find(r=>r.includes(`Id="${firstSheet}"`))?.match(/Target="([^"]+)"/)?.[1];
 const path=target?(target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'')):'xl/worksheets/sheet1.xml';
 const sheet=readEntry(buf,entries.get(path));if(!sheet)throw new SpreadsheetError('NOT_XLSX');
 const shared=[...(readEntry(buf,entries.get('xl/sharedStrings.xml'))??'').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m=>textOf(m[1]));
 const rows:SheetRows=[];
 for(const row of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)){
  const rowNumber=Number(row[0].match(/<row\b[^>]*\br="(\d+)"/)?.[1]??rows.length+1);
  if(!Number.isSafeInteger(rowNumber)||rowNumber<=rows.length)throw new SpreadsheetError('NOT_XLSX');
  if(rowNumber>SPREADSHEET_LIMITS.rows+1)throw new SpreadsheetError('TOO_MANY_ROWS');
  while(rows.length<rowNumber-1)rows.push([]);
  const values:string[]=[];
  for(const cell of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
   const attrs=cell[1],body=cell[2]??'',ref=attrs.match(/\br="([A-Z]+\d+)"/)?.[1],type=attrs.match(/\bt="(\w+)"/)?.[1];
   const index=ref?columnIndex(ref):values.length;if(index>=SPREADSHEET_LIMITS.columns)throw new SpreadsheetError('TOO_MANY_COLUMNS');
   const raw=body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
   const value=type==='s'?shared[Number(raw)]??'':type==='inlineStr'?textOf(body):type==='b'?(raw==='1'?'TRUE':'FALSE'):decode(raw??'');
   while(values.length<index)values.push('');values[index]=clean(value);
  }
  rows.push(values);
 }
 return rows;
}

export function readCsv(text:string):SheetRows{
 if(Buffer.byteLength(text)>SPREADSHEET_LIMITS.fileBytes)throw new SpreadsheetError('TOO_LARGE');
 text=text.replace(/^﻿/,'');
 const firstLine=text.split(/\r?\n/,1)[0]??'',delimiter=(firstLine.match(/;/g)?.length??0)>(firstLine.match(/,/g)?.length??0)?';':',';
 const rows:SheetRows=[];let row:string[]=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(quoted){if(ch==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(ch==='"')quoted=false;else cell+=ch;continue;}
  if(ch==='"'&&cell==='')quoted=true;
  else if(ch===delimiter){row.push(clean(cell));if(row.length>=SPREADSHEET_LIMITS.columns)throw new SpreadsheetError('TOO_MANY_COLUMNS');cell='';}
  else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(clean(cell));rows.push(row);row=[];cell='';if(rows.length>SPREADSHEET_LIMITS.rows+1)throw new SpreadsheetError('TOO_MANY_ROWS');}
  else cell+=ch;
 }
 if(cell!==''||row.length){row.push(clean(cell));rows.push(row);}
 if(rows.length>SPREADSHEET_LIMITS.rows+1)throw new SpreadsheetError('TOO_MANY_ROWS');
 return rows;
}

/** Detects by content, never by the client-provided MIME type or extension alone. */
export function readSpreadsheet(buf:Buffer):SheetRows{
 const rows=buf.length>=4&&buf.readUInt32LE(0)===0x04034b50?readXlsx(buf):readCsv(buf.toString('utf8'));
 // Keep empty rows so preview and the downloadable error report retain source row numbers.
 return rows;
}
