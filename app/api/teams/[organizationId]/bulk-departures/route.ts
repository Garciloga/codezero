import {observeOperation} from '../../../../../lib/operation-observability';
import {createAdminSupabase} from '../../../../../lib/admin';
import {boundedForm} from '../../../../../lib/bounded-form';
import {companyCapacity} from '../../../../../lib/company-server';
import {operationsCompany} from '../../../../../lib/operations-server';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../../lib/workspace-sandbox';
import {previewBulkDepartures} from '../../../../../lib/workforce/bulk-departure-preview.mjs';
import {commitAtomicBulkDeparture} from '../../../../../lib/workforce/bulk-departure-repository.mjs';
import {readSpreadsheet,SPREADSHEET_LIMITS} from '../../../../../lib/spreadsheet-reader';
import {parseBulkDepartureSheet} from '../../../../../lib/workforce/bulk-departure-import';
import {csvResponse} from '../../../../../lib/crm-csv';

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
type Member={organization_id:string;user_id:string;display_name:string;role:string;active:boolean;reports_to:string|null;last_activated_at:string|null};
type Selection={target_id:string;successor_id:string|null;reason:string};
type Prepared={target_id:string;successor_id:string|null;reason:string;expected_activated_at:string|null};

async function openAttendanceIssues(org:string,rows:Selection[]){
 const admin=createAdminSupabase(),ids=rows.map(r=>r.target_id);
 const employees=await admin.from('tt_employees').select('id,user_id').eq('organization_id',org).in('user_id',ids);
 if(employees.error)throw Error('ATTENDANCE_CHECK_UNAVAILABLE');
 if(!employees.data?.length)return [];
 const open=await admin.from('tt_work_sessions').select('employee_id').eq('organization_id',org).in('employee_id',employees.data.map(e=>e.id)).in('state',['WORKING','ON_BREAK','ON_MEAL']);
 if(open.error)throw Error('ATTENDANCE_CHECK_UNAVAILABLE');
 const openIds=new Set((open.data??[]).map(s=>s.employee_id));
 const users=new Set(employees.data.filter(e=>openIds.has(e.id)).map(e=>e.user_id?.toLowerCase()));
 return rows.flatMap((row,index)=>users.has(row.target_id.toLowerCase())?[{row:index+1,code:'ATTENDANCE_SESSION_OPEN'}]:[]);
}

async function importedPreview(form:FormData,org:string,actorId:string){
 const file=form.get('file');
 if(!(file instanceof File)||!(/\.(xlsx|csv)$/i).test(file.name)||file.size>SPREADSHEET_LIMITS.fileBytes)return json({error:'INVALID_FILE'},400);
 let parsed:ReturnType<typeof parseBulkDepartureSheet>;
 try{parsed=parseBulkDepartureSheet(readSpreadsheet(Buffer.from(await file.arrayBuffer())));}catch{return json({error:'INVALID_FILE'},400);}
 if(parsed.issues.length)return json({error:'INVALID_FILE_ROWS',issues:parsed.issues},422);
 const [members,capacity]=await Promise.all([membershipSnapshot(org),companyCapacity(org)]);
 const admin=createAdminSupabase(),activeById=new Map(members.filter(m=>m.active).map(m=>[m.user_id,m]));
 const byEmail=new Map<string,Member|null>();
 for(let start=0;start<members.length;start+=100){
  const ids=members.slice(start,start+100).filter(m=>m.active).map(m=>m.user_id);
  if(!ids.length)continue;
  const profiles=await admin.from('profiles').select('id,email').in('id',ids);
  if(profiles.error||!profiles.data)throw Error('COMPANY_DATA_UNAVAILABLE');
  for(const p of profiles.data){
   const member=activeById.get(p.id);
   if(!member||typeof p.email!=='string')continue;
   const key=p.email.trim().toLowerCase();
   byEmail.set(key,byEmail.has(key)?null:member);
  }
 }
 const issues:{row:number;code:string}[]=[],selection:Selection[]=[];
 for(const row of parsed.rows){
  const target=byEmail.get(row.email),successor=row.successorEmail?byEmail.get(row.successorEmail):null;
  if(!target){issues.push({row:row.row,code:'PERSON_NOT_FOUND_OR_AMBIGUOUS'});continue;}
  if(row.successorEmail&&!successor){issues.push({row:row.row,code:'SUCCESSOR_NOT_FOUND_OR_AMBIGUOUS'});continue;}
  selection.push({target_id:target.user_id,successor_id:successor?.user_id??null,reason:row.reason});
 }
 if(issues.length)return json({error:'INVALID_FILE_ROWS',issues},422);
 const plan=previewBulkDepartures(selection,{organizationId:org,actorId,members,used:capacity.used,seatLimit:capacity.contract?.seat_limit??0});
 if(!plan.ready)return json({error:'PREVIEW_REJECTED',issues:plan.issues.map(issue=>({...issue,row:issue.row===null?null:parsed.rows[issue.row-1]?.row??issue.row}))},409);
 const attendanceIssues=await openAttendanceIssues(org,selection);
 if(attendanceIssues.length)return json({error:'PREVIEW_REJECTED',issues:attendanceIssues.map(issue=>({...issue,row:parsed.rows[issue.row-1]?.row??issue.row}))},409);
 const byId=new Map(members.map(m=>[m.user_id.toLowerCase(),m]));
 const prepared:Prepared[]=plan.rows.map(r=>({target_id:r.target_id,successor_id:r.successor_id,reason:r.reason,expected_activated_at:byId.get(r.target_id)?.last_activated_at??null}));
 return json({capacity:plan.capacity,rows:prepared,selection,names:selection.map(r=>({id:r.target_id,name:byId.get(r.target_id)?.display_name??r.target_id}))});
}

async function membershipSnapshot(org:string){
 const admin=createAdminSupabase(),members:Member[]=[];
 let total:number|null=null;
 for(let start=0;start<50000;start+=500){
  const result=await admin.from('organization_memberships').select('organization_id,user_id,display_name,role,active,reports_to,last_activated_at',{count:'exact'}).eq('organization_id',org).order('user_id').range(start,start+499);
  if(result.error||result.count===null||!result.data||!Number.isSafeInteger(result.count))throw Error('COMPANY_DATA_UNAVAILABLE');
  if(total===null)total=result.count;
  if(result.count!==total||result.data.length!==Math.min(500,total-start))throw Error('COMPANY_DATA_CHANGED');
  members.push(...result.data);
  if(members.length===total)return members;
 }
 throw Error('COMPANY_DATA_TOO_LARGE');
}

async function handlePOST(req:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params;
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return json({error:'FORBIDDEN'},403);
 const session=await operationsCompany(org);if(!session)return json({error:'NOT_FOUND'},404);
 const rate=await consumeRateLimit('bulk-departures:'+session.user.id,20,600);if(!rate.allowed)return json({error:'RATE_LIMITED'},429);
 let form:FormData;try{form=await boundedForm(req,SPREADSHEET_LIMITS.fileBytes+65536);}catch{return json({error:'FORM_TOO_LARGE'},413);}
 const action=String(form.get('action')??''),requestId=String(form.get('request_id')??'');
 if(action==='import_preview'){
  try{return await importedPreview(form,org,session.user.id);}catch{return json({error:'COMPANY_DATA_UNAVAILABLE'},503);}
 }
 let rows:Selection[];
 try{rows=JSON.parse(String(form.get('rows')??''));}catch{return json({error:'INVALID_ROWS'},400);}
 if(!Array.isArray(rows)||rows.length<1||rows.length>100||rows.some(r=>!r||typeof r!=='object'||!isUuid(r.target_id)||typeof r.reason!=='string'||(r.successor_id!==null&&r.successor_id!==undefined&&!isUuid(r.successor_id))))return json({error:'INVALID_ROWS'},400);
 if(action!=='preview'&&action!=='commit')return json({error:'INVALID_ACTION'},400);
 if(action==='commit'&&(!isUuid(requestId)||form.get('confirm')!=='1'))return json({error:'CONFIRMATION_REQUIRED'},400);
 try{
  const [members,capacity]=await Promise.all([membershipSnapshot(org),companyCapacity(org)]);
  const context={organizationId:org,actorId:session.user.id,members,used:capacity.used,seatLimit:capacity.contract?.seat_limit??0};
  const plan=previewBulkDepartures(rows,context);
  if(!plan.ready)return json({error:'PREVIEW_REJECTED',issues:plan.issues},409);
  const attendanceIssues=await openAttendanceIssues(org,rows);
  if(attendanceIssues.length)return json({error:'PREVIEW_REJECTED',issues:attendanceIssues},409);
  const byId=new Map(members.map(m=>[m.user_id.toLowerCase(),m]));
  const prepared:Prepared[]=plan.rows.map(r=>({target_id:r.target_id,successor_id:r.successor_id,reason:r.reason,expected_activated_at:byId.get(r.target_id)?.last_activated_at??null}));
  if(action==='preview')return json({capacity:plan.capacity,rows:prepared});
  const expectedUsed=Number(form.get('expected_used'));
  let approved:Prepared[];
  try{approved=JSON.parse(String(form.get('approved_rows')??''));}catch{return json({error:'PREVIEW_REQUIRED'},400);}
  if(!Number.isSafeInteger(expectedUsed)||expectedUsed!==capacity.used||JSON.stringify(approved)!==JSON.stringify(prepared))return json({error:'STATE_CHANGED'},409);
  const result=await commitAtomicBulkDeparture(createAdminSupabase(),{organizationId:org,actorId:session.user.id,requestId,expectedUsed,rows:prepared});
  return json(result,result.status==='COMPLETED'?200:result.status==='REJECTED'?409:202);
 }catch{return json({error:'COMPANY_DATA_UNAVAILABLE'},503);}
}

async function handleGET(req:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params,session=await operationsCompany(org);if(!session)return json({error:'NOT_FOUND'},404);
 const query=new URL(req.url).searchParams,admin=createAdminSupabase();
 if(query.get('history')==='1'){
  const requestedPage=Number(query.get('page')??'1');
  if(!Number.isSafeInteger(requestedPage)||requestedPage<1||requestedPage>100000)return json({error:'INVALID_PAGE'},400);
  const start=(requestedPage-1)*50;
  const result=await admin.from('company_bulk_departure_receipts').select('request_id,actor_id,result,created_at',{count:'exact'}).eq('organization_id',org).order('created_at',{ascending:false}).order('request_id',{ascending:false}).range(start,start+49);
  if(result.error||result.count===null)return json({error:'RECEIPT_UNAVAILABLE'},503);
  return json({page:requestedPage,total:result.count,receipts:(result.data??[]).map(r=>({requestId:r.request_id,actorId:r.actor_id,createdAt:r.created_at,count:Array.isArray(r.result?.rows)?r.result.rows.length:0,usedBefore:r.result?.used_before??null,usedAfter:r.result?.used_after??null}))});
 }
 const requestId=query.get('request_id');if(!isUuid(requestId))return json({error:'INVALID_REQUEST'},400);
 const {data,error}=await admin.from('company_bulk_departure_receipts').select('actor_id,request_rows,result,created_at').eq('organization_id',org).eq('request_id',requestId).maybeSingle();
 if(error)return json({error:'RECEIPT_UNAVAILABLE'},503);
 if(!data)return json({error:'RECEIPT_NOT_FOUND'},404);
 if(query.get('format')==='csv'){
  const requested=Array.isArray(data.request_rows)?data.request_rows:[],applied=Array.isArray(data.result?.rows)?data.result.rows:[];
  const ids=requested.map((r:{target_id?:string})=>r.target_id).filter((id:unknown):id is string=>isUuid(id));
  const memberRows=await admin.from('organization_memberships').select('user_id,display_name').eq('organization_id',org).in('user_id',ids);
  if(memberRows.error)return json({error:'RECEIPT_UNAVAILABLE'},503);
  const names=new Map((memberRows.data??[]).map(m=>[m.user_id,m.display_name]));
  const statuses=new Map(applied.map((r:{target_id:string;status:string})=>[r.target_id,r.status]));
  const rows=[['fila','fecha UTC','solicitud','actor','persona','nombre','motivo','sucesor','resultado','cupos antes','cupos después'],...requested.map((r:{target_id:string;reason:string;successor_id:string|null},i:number)=>[i+1,data.created_at,requestId,data.actor_id,r.target_id,names.get(r.target_id)??'',r.reason,r.successor_id??'',statuses.get(r.target_id)??'',data.result?.used_before??'',data.result?.used_after??''])];
  return csvResponse(rows,`bajas-${requestId}.csv`);
 }
 return json(data.result);
}

export const POST=observeOperation('team',handlePOST,true);
export const GET=observeOperation('team',handleGET,true);
