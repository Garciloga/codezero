/** ENT-IMPORT-01: validation for bulk team invitations from Excel/CSV.
 * Pure policy: the database RPC re-checks permissions, capacity and roles atomically. */
import type {SheetRows} from './spreadsheet-reader.ts';
export const IMPORT_MAX_ROWS=5000;
/** The existing stage_company_import RPC commits at most 500 rows atomically. */
export const IMPORT_CHUNK_ROWS=500;
export const IMPORT_ROLES=['admin','manager','supervisor','learner'] as const;
export type ImportRole=typeof IMPORT_ROLES[number];
export type ImportRow={row:number;email:string;display_name:string|null;role:ImportRole;job_title:string|null;team:string|null;reports_to_email:string|null;employee_number:string|null;branch_code:string|null;department:string|null;hired_on:string|null};
export type ImportIssue={row:number;field:'email'|'role'|'team'|'reports_to'|'job_title'|'display_name'|'employee_number'|'branch'|'department'|'hired_on'|'file';code:string};
export type ImportContext={memberEmails:Iterable<string>;pendingEmails:Iterable<string>;teams:Iterable<string>;managerEmails:Iterable<string>;available:number;
 /** Enterprise 860 · altas: former members are rehired, never re-invited blindly. */
 formerEmails?:Iterable<string>;branchCodes?:Iterable<string>;departments?:Iterable<string>;
 /** Employee numbers already tied to an account; numbers of files without an account are linked instead. */
 linkedEmployeeNumbers?:Iterable<string>};
export type ImportPreview={rows:ImportRow[];issues:ImportIssue[];skipped:{row:number;email:string;reason:'already_member'|'already_invited'|'duplicate_in_file'|'former_member'}[];capacity:{available:number;required:number;ok:boolean}};

const HEADERS:Record<string,keyof Omit<ImportRow,'row'>>={
 correo:'email','correo electronico':'email',email:'email','e-mail':'email',mail:'email',
 nombre:'display_name','nombre completo':'display_name',name:'display_name','full name':'display_name',
 rol:'role',role:'role',
 puesto:'job_title','cargo':'job_title','job title':'job_title',title:'job_title',
 equipo:'team',team:'team',area:'team',
 'numero de empleado':'employee_number','no de empleado':'employee_number','numero empleado':'employee_number','employee number':'employee_number',
 sucursal:'branch_code','codigo de sucursal':'branch_code','centro de trabajo':'branch_code',branch:'branch_code',
 departamento:'department',department:'department',
 'fecha de ingreso':'hired_on','fecha ingreso':'hired_on','hired on':'hired_on',
 'reporta a':'reports_to_email','jefe directo':'reports_to_email','correo del jefe':'reports_to_email',manager:'reports_to_email','reports to':'reports_to_email',
};
const ROLE_ALIASES:Record<string,ImportRole>={
 admin:'admin',administrador:'admin',administradora:'admin',
 manager:'manager',gerente:'manager',
 supervisor:'supervisor',supervisora:'supervisor',
 learner:'learner',colaborador:'learner',colaboradora:'learner',alumno:'learner',alumna:'learner',empleado:'learner',empleada:'learner','':'learner',
};
const fold=(s:string)=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[_\s]+/g,' ').trim();
/** Accepts 2026-11-27 or 27/11/2026; returns ISO or null. */
export function importDate(value:string):string|null{
 const v=value.trim();let y:number,m:number,d:number;
 let match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
 if(match){y=+match[1];m=+match[2];d=+match[3];}
 else if((match=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v))){d=+match[1];m=+match[2];y=+match[3];}
 else return null;
 const date=new Date(Date.UTC(y,m-1,d));
 if(y<1950||y>2100||date.getUTCMonth()!==m-1||date.getUTCDate()!==d)return null;
 return date.toISOString().slice(0,10);
}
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
 if(!columns.includes('email'))return {rows,issues:[{row:1,field:'file',code:'MISSING_EMAIL_COLUMN'}],skipped,capacity:{available:context.available,required:0,ok:true}};
 if(data.length>IMPORT_MAX_ROWS)return {rows,issues:[{row:1,field:'file',code:'TOO_MANY_ROWS'}],skipped,capacity:{available:context.available,required:0,ok:true}};
 const members=new Set([...context.memberEmails].map(importEmail)),pending=new Set([...context.pendingEmails].map(importEmail));
 const teams=new Map([...context.teams].map(t=>[fold(t),t])),managers=new Set([...context.managerEmails].map(importEmail));
 const seen=new Set<string>();
 const parsed=data.map((cells,i)=>{const value=(key:keyof Omit<ImportRow,'row'>)=>cells[columns.indexOf(key)]??'';return {row:i+2,email:importEmail(value('email')),name:value('display_name').trim(),role:fold(value('role')),job:value('job_title').trim(),team:value('team').trim(),reports:importEmail(value('reports_to_email')),number:value('employee_number').trim(),branch:value('branch_code').trim(),dept:value('department').trim(),hired:value('hired_on').trim()};});
 const former=new Set([...(context.formerEmails??[])].map(importEmail)),linkedNumbers=new Set([...(context.linkedEmployeeNumbers??[])].map(n=>n.trim()));
 const branches=new Map([...(context.branchCodes??[])].map(b=>[b.trim().toUpperCase(),b])),departments=new Map([...(context.departments??[])].map(d=>[fold(d),d]));
 const seenNumbers=new Set<string>();
 for(const p of parsed){
  // 5.5: fully blank lines (common at the end of a sheet) are ignored instead of reported as invalid emails.
  if(!p.email&&!p.name&&!p.role&&!p.job&&!p.team&&!p.reports&&!p.number&&!p.branch&&!p.dept&&!p.hired)continue;
  const before=issues.length;
  if(!validImportEmail(p.email)){issues.push({row:p.row,field:'email',code:'INVALID_EMAIL'});continue;}
  if(seen.has(p.email)){skipped.push({row:p.row,email:p.email,reason:'duplicate_in_file'});continue;}
  seen.add(p.email);
  if(members.has(p.email)){skipped.push({row:p.row,email:p.email,reason:'already_member'});continue;}
  if(pending.has(p.email)){skipped.push({row:p.row,email:p.email,reason:'already_invited'});continue;}
  if(former.has(p.email)){skipped.push({row:p.row,email:p.email,reason:'former_member'});continue;}
  const role=ROLE_ALIASES[p.role];if(!role)issues.push({row:p.row,field:'role',code:'INVALID_ROLE'});
  if(p.name.length>120||formulaLike(p.name)||unsafeText(p.name))issues.push({row:p.row,field:'display_name',code:'INVALID_NAME'});
  if(p.job.length>120||formulaLike(p.job)||unsafeText(p.job))issues.push({row:p.row,field:'job_title',code:'INVALID_JOB_TITLE'});
  const team=p.team?teams.get(fold(p.team)):null;if(p.team&&!team)issues.push({row:p.row,field:'team',code:'UNKNOWN_TEAM'});
  if(p.reports&&(p.reports===p.email||!validImportEmail(p.reports)||!managers.has(p.reports)))issues.push({row:p.row,field:'reports_to',code:'UNKNOWN_MANAGER'});
  if(p.number&&(!/^[A-Za-z0-9_.-]{1,40}$/.test(p.number)||seenNumbers.has(p.number)))issues.push({row:p.row,field:'employee_number',code:'INVALID_EMPLOYEE_NUMBER'});
  else if(p.number&&linkedNumbers.has(p.number))issues.push({row:p.row,field:'employee_number',code:'EMPLOYEE_NUMBER_TAKEN'});
  if(p.number)seenNumbers.add(p.number);
  const branch=p.branch?branches.get(p.branch.toUpperCase()):null;if(p.branch&&!branch)issues.push({row:p.row,field:'branch',code:'UNKNOWN_BRANCH'});
  const dept=p.dept?departments.get(fold(p.dept)):null;if(p.dept&&!dept)issues.push({row:p.row,field:'department',code:'UNKNOWN_DEPARTMENT'});
  const hired=importDate(p.hired);if(p.hired&&!hired)issues.push({row:p.row,field:'hired_on',code:'INVALID_HIRED_ON'});
  if((branch||dept||hired)&&!p.number)issues.push({row:p.row,field:'employee_number',code:'EMPLOYEE_NUMBER_REQUIRED'});
  if(issues.length===before&&role)rows.push({row:p.row,email:p.email,display_name:p.name||null,role,job_title:p.job||null,team:team??null,reports_to_email:p.reports||null,employee_number:p.number||null,branch_code:branch??null,department:dept??null,hired_on:hired});
 }
 const required=rows.length;
 return {rows,issues,skipped,capacity:{available:context.available,required,ok:required<=context.available}};
}
export const importReady=(preview:ImportPreview)=>preview.issues.length===0&&preview.capacity.ok&&preview.rows.length>0;

export const IMPORT_ISSUE_LABELS:Record<string,string>={
 MISSING_EMAIL_COLUMN:'El archivo necesita una columna «correo».',TOO_MANY_ROWS:`Máximo ${IMPORT_MAX_ROWS} personas por archivo.`,
 INVALID_EMAIL:'Correo inválido.',INVALID_ROLE:'Rol no reconocido: usa colaborador, supervisor, gerente o administrador.',
 INVALID_NAME:'Nombre demasiado largo, con fórmula o con caracteres invisibles.',INVALID_JOB_TITLE:'Puesto demasiado largo, con fórmula o con caracteres invisibles.',
 INVALID_EMPLOYEE_NUMBER:'Número de empleado inválido o repetido en el archivo (letras, números, punto, guion; máximo 40).',EMPLOYEE_NUMBER_TAKEN:'Ese número de empleado ya pertenece a una persona con cuenta.',
 EMPLOYEE_NUMBER_REQUIRED:'Para asignar sucursal, departamento o fecha de ingreso, indica el número de empleado.',UNKNOWN_BRANCH:'La sucursal no existe o está inactiva; usa su código.',
 UNKNOWN_DEPARTMENT:'El departamento no existe en tu compañía.',INVALID_HIRED_ON:'Fecha de ingreso inválida: usa AAAA-MM-DD o DD/MM/AAAA.',
 UNKNOWN_TEAM:'El equipo no existe en tu compañía; créalo antes de importar.',UNKNOWN_MANAGER:'El jefe directo debe ser un miembro activo de la compañía con rol de supervisor, gerente o administrador. Importa primero a los jefes.',
};
/** Template opened correctly by Excel in Spanish locales (BOM + semicolon). */
export const IMPORT_TEMPLATE_CSV='﻿'+['correo;nombre;rol;puesto;equipo;reporta a;numero de empleado;sucursal;departamento;fecha de ingreso','laura.perez@empresa.com;Laura Pérez;supervisor;Supervisora de soporte;Soporte;;E-1001;;;','ana.lopez@empresa.com;Ana López;colaborador;Analista de soporte;Soporte;;E-1002;;;'].join('\r\n')+'\r\n';
