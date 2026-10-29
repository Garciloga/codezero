import type {StaffImportRow} from './bulk-import.ts';

/** Browser-safe CSV parser for an *untrusted preview only*. No network, PII log,
 * automatic enrichment, skipping invalid records, XLSX parsing or writes.
 * Server repeats independent validation after receiving the normalized JSON.
 */
export type StaffCsvResult =
  | {readonly ok:true;readonly rows:readonly StaffImportRow[]}
  | {readonly ok:false;readonly reason:
     'FILE_TOO_LARGE'|'INVALID_CSV'|'INVALID_HEADER'|'INVALID_ROW'|'TOO_MANY_ROWS'|'NO_ROWS';
     readonly line:number};
const reject=(reason:Exclude<StaffCsvResult,{ok:true}>['reason'],line:number):StaffCsvResult=>
  ({ok:false,reason,line});
export const STAFF_CSV_COLUMNS=['externalEmployeeId','email','teamCode','positionKey'] as const;
export const MAX_STAFF_CSV_CHARS=48000;
export const MAX_STAFF_CSV_ROWS=100;

export function parseStaffImportCsv(raw:string):StaffCsvResult{
  if(typeof raw!=='string')return reject('INVALID_CSV',1);
  if(raw.length>MAX_STAFF_CSV_CHARS)return reject('FILE_TOO_LARGE',1);
  const text=raw.startsWith('\uFEFF')?raw.slice(1):raw;
  if(!text.length)return reject('NO_ROWS',1);
  const lines:string[][]=[];
  let cells:string[]=[],cell='',quoted=false,closed=false,started=false,line=1;
  const pushCell=()=>{cells.push(cell);cell='';started=false;closed=false;};
  const pushLine=():StaffCsvResult|null=>{
    pushCell();
    if(cells.length!==4)return reject(lines.length===0?'INVALID_HEADER':'INVALID_ROW',line);
    if(lines.length>=MAX_STAFF_CSV_ROWS+1)return reject('TOO_MANY_ROWS',line);
    lines.push(cells);cells=[];
    return null;
  };
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){
      if(c==='"'){
        if(text[i+1]==='"'){cell+='"';i++;}
        else{quoted=false;closed=true;}
      }else if(c==='\n'||c==='\r'||c==='\0'){
        // Reject embedded newlines and NUL in identity fields; no silent split.
        return reject('INVALID_CSV',line);
      }else{cell+=c;}
      continue;
    }
    if(c==='\r'||c==='\n'){
      if(c==='\r'&&text[i+1]!=='\n')return reject('INVALID_CSV',line);
      const issue=pushLine();if(issue)return issue;
      if(c==='\r')i++;
      line++;continue;
    }
    if(c===','){pushCell();continue;}
    if(c==='"'){
      if(started||closed||cell.length)return reject('INVALID_CSV',line);
      quoted=true;started=true;continue;
    }
    if(closed||c==='\0')return reject('INVALID_CSV',line);
    cell+=c;started=true;
    if(cell.length>300)return reject('INVALID_ROW',line);
  }
  if(quoted)return reject('INVALID_CSV',line);
  if(cells.length||cell.length||started||closed){
    const issue=pushLine();if(issue)return issue;
  }
  if(lines.length===0)return reject('NO_ROWS',1);
  const header=lines[0];
  if(new Set(header).size!==4||
     STAFF_CSV_COLUMNS.some(name=>!header.includes(name)))
    return reject('INVALID_HEADER',1);
  if(lines.length===1)return reject('NO_ROWS',2);
  const keys=STAFF_CSV_COLUMNS;
  const at=Object.fromEntries(keys.map(key=>[key,header.indexOf(key)])) as Record<typeof keys[number],number>;
  const rows=lines.slice(1).map(fields=>({
    externalEmployeeId:fields[at.externalEmployeeId],
    email:fields[at.email],teamCode:fields[at.teamCode],positionKey:fields[at.positionKey],
  }));
  return {ok:true,rows};
}
