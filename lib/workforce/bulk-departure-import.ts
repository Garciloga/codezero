import type {SheetRows} from '../spreadsheet-reader';

export type DepartureImportRow={row:number;email:string;reason:'left_company'|'role_change'|'other';successorEmail:string|null};
export type DepartureImportIssue={row:number;code:string};
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normal=(value:string)=>value.trim().toLowerCase();
const reasons:Record<string,DepartureImportRow['reason']>={
 left_company:'left_company','dejo la empresa':'left_company','dejó la empresa':'left_company',
 role_change:'role_change','cambio de funcion':'role_change','cambio de función':'role_change',
 other:'other',otro:'other','otro motivo':'other'
};

/** Parse a bounded worksheet without resolving identities outside the current tenant. */
export function parseBulkDepartureSheet(sheet:SheetRows):{rows:DepartureImportRow[];issues:DepartureImportIssue[]}{
 const issues:DepartureImportIssue[]=[],rows:DepartureImportRow[]=[];
 if(!sheet.length)return {rows,issues:[{row:1,code:'EMPTY_FILE'}]};
 const headers=sheet[0].map(normal),find=(names:string[])=>headers.findIndex(h=>names.includes(h));
 const emailColumn=find(['correo','email','correo electrónico','correo electronico']);
 const reasonColumn=find(['motivo','reason']);
 const successorColumn=find(['sucesor_correo','correo sucesor','correo del sucesor']);
 if(emailColumn<0||reasonColumn<0||new Set(headers.filter(Boolean)).size!==headers.filter(Boolean).length)return {rows,issues:[{row:1,code:'INVALID_HEADERS'}]};
 const seen=new Set<string>();
 for(let i=1;i<sheet.length;i++){
  const row=sheet[i],number=i+1;
  if(row.every(v=>!v?.trim()))continue;
  const email=normal(row[emailColumn]??''),reason=reasons[normal(row[reasonColumn]??'')],successorEmail=normal(row[successorColumn]??'')||null;
  if(!emailPattern.test(email)||email.length>200){issues.push({row:number,code:'INVALID_EMAIL'});continue;}
  if(seen.has(email)){issues.push({row:number,code:'DUPLICATE_EMAIL'});continue;}
  seen.add(email);
  if(!reason){issues.push({row:number,code:'INVALID_REASON'});continue;}
  if(successorEmail&&(!emailPattern.test(successorEmail)||successorEmail.length>200)){issues.push({row:number,code:'INVALID_SUCCESSOR_EMAIL'});continue;}
  rows.push({row:number,email,reason,successorEmail});
 }
 if(!rows.length&&!issues.length)issues.push({row:1,code:'EMPTY_FILE'});
 if(rows.length>100)issues.push({row:1,code:'BATCH_OVER_100'});
 return {rows,issues};
}
