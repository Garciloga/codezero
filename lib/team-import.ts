/** ENT-IMPORT-01: validation for bulk team invitations from Excel/CSV.
 * Pure policy: the database RPC re-checks permissions, capacity and roles atomically. */
import type {SheetRows} from './spreadsheet-reader.ts';
export const IMPORT_MAX_ROWS=500;
export const IMPORT_ROLES=['admin','manager','supervisor','learner'] as const;
export type ImportRole=typeof IMPORT_ROLES[number];
export type ImportRow={row:number;email:string;display_name:string|null;role:ImportRole;job_title:string|null;team:string|null;reports_to_email:string|null};
export type ImportIssue={row:number;field:'email'|'role'|'team'|'reports_to'|'job_title'|'display_name'|'file';code:string};
export type ImportContext={memberEmails:Iterable<string>;pendingEmails:Iterable<string>;teams:Iterable<string>;managerEmails:Iterable<string>;available:number};
export type ImportPreview={rows:ImportRow[];issues:ImportIssue[];skipped:{row:number;email:string;reason:'already_member'|'already_invited'|'duplicate_in_file'}[];capacity:{available:number;required:number;ok:boolean}};

const HEADERS:Record<string,keyof Omit<ImportRow,'row'>>={
 correo:'email','correo electronico':'email',email:'email','e-mail':'email',mail:'email',
 nombre:'display_name','nombre completo':'display_name',name:'display_name','full name':'display_name',
 rol:'role',role:'role',
 puesto:'job_title','cargo':'job_title','job title':'job_title',title:'job_title',
 equipo:'team',team:'team',area:'team',
 'reporta a':'reports_to_email','jefe directo':'reports_to_email','correo del jefe':'reports_to_email',manager:'reports_to_email','reports to':'reports_to_email',
};
const ROLE_ALIASES:Record<string,ImportRole>={
 admin:'admin',administrador:'admin',administradora:'admin',
 manager:'manager',gerente:'manager',
 supervisor:'supervisor',supervisora:'supervisor',
 learner:'learner',colaborador:'learner',colaboradora:'learner',alumno:'learner',alumna:'learner',empleado:'learner',empleada:'learner','':'learner',
};
const fold=(s:string)=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[_\s]+/g,' ').trim();
export const importEmail=(value:string)=>value.trim().toLowerCase();
export const validImportEmail=(email:string)=>email.length<=200&&/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)&&!email.includes('..');
// Spreadsheet formula prefixes are refused so exported data never becomes executable.
const formulaLike=(value:string)=>/^[=+\-@\t\r]/.test(value);
// 5.5: control characters and invisible direction marks can disguise a name; they are refused, not stripped.
const unsafeText=(value:string)=>/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(value);

export function previewTeamImport(sheet:SheetRows,context:ImportContext):ImportPreview{
 const issues:ImportIssue[]=[],rows:ImportRow[]=[],skipped:ImportPreview['skipped']=[];
 const [header=[],...data]=sheet;
 const columns=header.map(h=>HEADERS[fold(h)]??null);
 // Aliases must resolve to exactly one column: silently choosing the first can
 // preview a different role or recipient from the one the operator intended.
 const recognized=columns.filter((column):column is keyof Omit<ImportRow,'row'>=>column!==null);
 if(new Set(recognized).size!==recognized.length)return {rows,issues:[{row:1,field:'file',code:'DUPLICATE_COLUMN'}],skipped,capacity:{available:context.available,required:0,ok:true}};
 if(!columns.includes('email'))return {rows,issues:[{row:1,field:'file',code:'MISSING_EMAIL_COLUMN'}],skipped,capacity:{available:context.available,required:0,ok:true}};
 if(data.length>IMPORT_MAX_ROWS)return {rows,issues:[{row:1,field:'file',code:'TOO_MANY_ROWS'}],skipped,capacity:{available:context.available,required:0,ok:true}};
 const members=new Set([...context.memberEmails].map(importEmail)),pending=new Set([...context.pendingEmails].map(importEmail));
 const teams=new Map([...context.teams].map(t=>[fold(t),t])),managers=new Set([...context.managerEmails].map(importEmail));
 const seen=new Set<string>();
 const parsed=data.map((cells,i)=>{const value=(key:keyof Omit<ImportRow,'row'>)=>cells[columns.indexOf(key)]??'';return {row:i+2,email:importEmail(value('email')),name:value('display_name').trim(),role:fold(value('role')),job:value('job_title').trim(),team:value('team').trim(),reports:importEmail(value('reports_to_email'))};});
 for(const p of parsed){
  // 5.5: fully blank lines (common at the end of a sheet) are ignored instead of reported as invalid emails.
  if(!p.email&&!p.name&&!p.role&&!p.job&&!p.team&&!p.reports)continue;
  const before=issues.length;
  if(!validImportEmail(p.email)){issues.push({row:p.row,field:'email',code:'INVALID_EMAIL'});continue;}
  if(seen.has(p.email)){skipped.push({row:p.row,email:p.email,reason:'duplicate_in_file'});continue;}
  seen.add(p.email);
  if(members.has(p.email)){skipped.push({row:p.row,email:p.email,reason:'already_member'});continue;}
  if(pending.has(p.email)){skipped.push({row:p.row,email:p.email,reason:'already_invited'});continue;}
  const role=ROLE_ALIASES[p.role];if(!role)issues.push({row:p.row,field:'role',code:'INVALID_ROLE'});
  if(p.name.length>120||formulaLike(p.name)||unsafeText(p.name))issues.push({row:p.row,field:'display_name',code:'INVALID_NAME'});
  if(p.job.length>120||formulaLike(p.job)||unsafeText(p.job))issues.push({row:p.row,field:'job_title',code:'INVALID_JOB_TITLE'});
  const team=p.team?teams.get(fold(p.team)):null;if(p.team&&!team)issues.push({row:p.row,field:'team',code:'UNKNOWN_TEAM'});
  if(p.reports&&(p.reports===p.email||!validImportEmail(p.reports)||!managers.has(p.reports)))issues.push({row:p.row,field:'reports_to',code:'UNKNOWN_MANAGER'});
  if(issues.length===before&&role)rows.push({row:p.row,email:p.email,display_name:p.name||null,role,job_title:p.job||null,team:team??null,reports_to_email:p.reports||null});
 }
 const required=rows.length;
 return {rows,issues,skipped,capacity:{available:context.available,required,ok:required<=context.available}};
}
export const importReady=(preview:ImportPreview)=>preview.issues.length===0&&preview.capacity.ok&&preview.rows.length>0;

export const IMPORT_ISSUE_LABELS:Record<string,string>={
 MISSING_EMAIL_COLUMN:'El archivo necesita una columna «correo».',TOO_MANY_ROWS:`Máximo ${IMPORT_MAX_ROWS} personas por archivo.`,
 DUPLICATE_COLUMN:'Hay columnas repetidas para el mismo dato; conserva una sola columna por campo.',
 INVALID_EMAIL:'Correo inválido.',INVALID_ROLE:'Rol no reconocido: usa colaborador, supervisor, gerente o administrador.',
 INVALID_NAME:'Nombre demasiado largo, con fórmula o con caracteres invisibles.',INVALID_JOB_TITLE:'Puesto demasiado largo, con fórmula o con caracteres invisibles.',
 UNKNOWN_TEAM:'El equipo no existe en tu compañía; créalo antes de importar.',UNKNOWN_MANAGER:'El jefe directo debe ser un miembro activo de la compañía con rol de supervisor, gerente o administrador. Importa primero a los jefes.',
};
/** Template opened correctly by Excel in Spanish locales (BOM + semicolon). */
export const IMPORT_TEMPLATE_CSV='﻿'+['correo;nombre;rol;puesto;equipo;reporta a','laura.perez@empresa.com;Laura Pérez;supervisor;Supervisora de soporte;Soporte;','ana.lopez@empresa.com;Ana López;colaborador;Analista de soporte;Soporte;'].join('\r\n')+'\r\n';
