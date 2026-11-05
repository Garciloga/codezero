const EXPECTED_QA_REF='lfbviwinvgcydgcpfezp';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const env=(k:string)=>Deno.env.get(k)??'';
const BASE=env('SUPABASE_URL').replace(/\/$/,'');
const SERVICE=env('SUPABASE_SERVICE_ROLE_KEY');
const PUBLIC_KEY=env('SUPABASE_ANON_KEY');
const enc=new TextEncoder();
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
type Data=Record<string,unknown>;
type RpcResult={value?:unknown,unavailable?:true,forbidden?:true};
const ok=(data:Data)=>new Response(JSON.stringify({ok:true,...data}),{status:200,headers});
const fail=(status:number,error:string)=>new Response(JSON.stringify({ok:false,error}),{status,headers});
const validId=(x:unknown):x is string=>typeof x==='string'&&UUID.test(x);
function configured(){try{return new URL(BASE).hostname===EXPECTED_QA_REF+'.supabase.co'&&!!SERVICE&&!!PUBLIC_KEY}catch{return false}}
function readLimit(s:string|null,n:number){if(s==null)return n;if(!/^(?:[1-9]|[1-4][0-9]|50)$/.test(s))return null;return Number(s)}
async function userId(req:Request):Promise<string|null>{
 const bearer=req.headers.get('authorization')||'';
 if(!/^Bearer [^\s]{20,}$/.test(bearer)||bearer.slice(7)===SERVICE)return null;
 try{
  const r=await fetch(BASE+'/auth/v1/user',{headers:{authorization:bearer,apikey:PUBLIC_KEY,accept:'application/json'},signal:AbortSignal.timeout(6000)});
  if(!r.ok)return null;
  const user=await r.json() as Data;
  return user.is_anonymous!==true&&validId(user.id)?user.id:null;
 }catch{return null}
}
async function rpc(name:string,args:Data):Promise<RpcResult>{
 try{
  const r=await fetch(BASE+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:SERVICE,authorization:'Bearer '+SERVICE,'Content-Type':'application/json',accept:'application/json','Cache-Control':'no-store'},body:JSON.stringify(args),signal:AbortSignal.timeout(7000)});
  if(!r.ok)return {forbidden:r.status===400||r.status===403||r.status===404};
  if(r.status===204)return {value:null};
  return {value:await r.json()};
 }catch{return {unavailable:true}}
}
function rpcResponse(r:RpcResult,label:string){
 if(r.unavailable)return fail(503,'QA_BACKEND_UNAVAILABLE');
 if(r.forbidden)return fail(404,'NOT_FOUND_OR_NOT_ALLOWED');
 if(!('value' in r))return fail(503,'QA_BACKEND_UNAVAILABLE');
 return ok({[label]:r.value});
}
async function body(req:Request):Promise<Data|null>{
 if(!(req.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))return null;
 const n=Number(req.headers.get('content-length')||'0');
 if(!Number.isFinite(n)||n>8192)return null;
 try{const txt=await req.text();if(enc.encode(txt).byteLength>8192)return null;const d:unknown=JSON.parse(txt);return d!==null&&typeof d==='object'&&!Array.isArray(d)?d as Data:null;}catch{return null}
}
Deno.serve(async(req:Request):Promise<Response>=>{
 if(!configured())return fail(503,'QA_ENVIRONMENT_NOT_CONFIGURED');
 if(req.headers.has('origin'))return fail(403,'SERVER_SIDE_ONLY');
 const actor=await userId(req);if(!actor)return fail(401,'UNAUTHORIZED');
 const url=new URL(req.url);const parts=url.pathname.split('/').filter(Boolean);
 const ix=parts.indexOf('garciloga-qa-module-api');
 if(ix<0)return fail(404,'NOT_FOUND');
 const path=parts.slice(ix+1).join('/');const method=req.method.toUpperCase();
 if(path==='health'&&method==='GET')return ok({environment:'QA',available:true});
 if(path==='mentoring/availability'&&method==='GET'){
  const limit=readLimit(url.searchParams.get('limit'),30);
  if(limit===null)return fail(400,'INVALID_LIMIT');
  return rpcResponse(await rpc('list_mentoring_available_slots',{p_actor:actor,p_limit:limit}),'slots');
 }
 if(path==='timeoff/balance'&&method==='GET'){
  const org=url.searchParams.get('organization'),employee=url.searchParams.get('employee');
  if(!validId(org)||!validId(employee))return fail(400,'INVALID_BALANCE_REQUEST');
  return rpcResponse(await rpc('leave_employee_balance_summary',{p_org:org,p_actor:actor,p_employee:employee}),'balances');
 }
 if(path==='timeoff/employee/policies'&&method==='GET'){
  const org=url.searchParams.get('organization');
  if(!validId(org))return fail(400,'INVALID_ORGANIZATION');
  return rpcResponse(await rpc('qa_leave_employee_policies',{
    p_org:org,p_actor:actor
  }),'employee');
 }
 if(path==='timeoff/employee/calendar/preview'&&method==='GET'){
  const org=url.searchParams.get('organization'),policy=url.searchParams.get('policyId');
  const start=url.searchParams.get('startDate'),end=url.searchParams.get('endDate');
  const dateOk=(v:string|null)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&
    Number.isFinite(Date.parse(v+'T12:00:00Z'))&&
    new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
  if(!validId(org)||!validId(policy)||!dateOk(start)||!dateOk(end))
    return fail(400,'INVALID_CALENDAR_PREVIEW');
  return rpcResponse(await rpc('qa_leave_employee_calendar_preview',{
    p_org:org,p_actor:actor,p_policy:policy,p_start:start,p_end:end
  }),'quote');
 }
 if(path==='timeoff/employee/calendar/submit'&&method==='POST'){
  const d=await body(req);
  const dateOk=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&
    Number.isFinite(Date.parse(v+'T12:00:00Z'))&&
    new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
  if(!d||!validId(d.organization)||!validId(d.policyId)||!validId(d.idempotencyKey)||
     !dateOk(d.startDate)||!dateOk(d.endDate)||
     (d.reason!==undefined&&typeof d.reason!=='string')||
     (typeof d.reason==='string'&&d.reason.length>500))
    return fail(400,'INVALID_CALENDAR_SUBMISSION');
  return rpcResponse(await rpc('qa_leave_employee_submit_calendar_range',{
    p_org:d.organization,p_actor:actor,p_policy:d.policyId,
    p_start:d.startDate,p_end:d.endDate,p_reason:typeof d.reason==='string'?d.reason:'',
    p_idempotency:d.idempotencyKey
  }),'request');
 }
 if(path==='timeoff/reconcile/full-day/capture'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!validId(d.shiftId))
     return fail(400,'INVALID_FULL_DAY_EVIDENCE_CAPTURE');
  return rpcResponse(await rpc('qa_leave_full_day_capture',{
     p_org:d.organization,p_shift:d.shiftId,p_actor:actor
  }),'fullDay');
 }
 if(path==='timeoff/reconcile/queue'&&method==='GET'){
  const org=url.searchParams.get('organization');
  const limit=readLimit(url.searchParams.get('limit'),30);
  if(!validId(org)||limit===null)return fail(400,'INVALID_RECONCILIATION_QUEUE');
  return rpcResponse(await rpc('qa_leave_shift_queue',{
    p_org:org,p_actor:actor,p_limit:limit
  }),'queue');
 }
 if(path==='timeoff/reconcile/alerts'&&method==='GET'){
  const org=url.searchParams.get('organization');
  const raw=url.searchParams.get('limit');
  const limit=raw===null?40:/^(?:[1-9]|[1-5][0-9]|60)$/.test(raw)?Number(raw):null;
  if(!validId(org)||limit===null)return fail(400,'INVALID_SHIFT_ALERT_QUERY');
  return rpcResponse(await rpc('qa_leave_shift_alerts',{
    p_org:org,p_actor:actor,p_limit:limit
  }),'alerts');
 }
 if(path==='timeoff/reconcile/capture'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!validId(d.shiftId))
    return fail(400,'INVALID_SHIFT_CAPTURE');
  return rpcResponse(await rpc('qa_leave_shift_capture',{
    p_org:d.organization,p_shift:d.shiftId,p_actor:actor
  }),'capture');
 }
 if(path==='timeoff/reconcile/alert-review'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!validId(d.alertId)||
    !validId(d.idempotencyKey)||!['ACKNOWLEDGED_FOR_MANUAL_REVIEW','ESCALATED_FOR_CORRECTION'].includes(d.action)||
    typeof d.reason!=='string'||d.reason.trim().length<10||d.reason.trim().length>1000)
    return fail(400,'INVALID_SHIFT_ALERT_REVIEW');
  return rpcResponse(await rpc('qa_leave_shift_alert_review',{
    p_org:d.organization,p_actor:actor,p_alert:d.alertId,p_action:d.action,
    p_reason:d.reason,p_idempotency:d.idempotencyKey
  }),'review');
 }
 if(path==='timeoff/reconcile/return'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!validId(d.reconciliationId)||
    !validId(d.idempotencyKey)||typeof d.reason!=='string'||
    d.reason.trim().length<6||d.reason.trim().length>1000)
    return fail(400,'INVALID_RECONCILIATION_RETURN');
  return rpcResponse(await rpc('qa_leave_shift_return_for_correction',{
    p_org:d.organization,p_actor:actor,p_reconciliation:d.reconciliationId,
    p_reason:d.reason,p_idempotency:d.idempotencyKey
  }),'correction');
 }
 if(path==='timeoff/admin/rest-day'&&method==='POST'){
  const d=await body(req);
  const dateOk=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&
    Number.isFinite(Date.parse(v+'T12:00:00Z'))&&
    new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
  if(!d||!validId(d.organization)||!validId(d.employeeId)||!validId(d.idempotencyKey)||
     !dateOk(d.day)||!['CONFIRM','REVOKE'].includes(d.action)||
     typeof d.reason!=='string'||d.reason.trim().length<12||d.reason.trim().length>240)
    return fail(400,'INVALID_REST_DAY_ATTESTATION');
  return rpcResponse(await rpc('qa_leave_admin_set_rest_day',{
    p_org:d.organization,p_actor:actor,p_employee:d.employeeId,
    p_day:d.day,p_action:d.action,p_reason:d.reason,p_idempotency:d.idempotencyKey
  }),'restDay');
 }
 if(path==='timeoff/employee/range'&&method==='POST'){
  const d=await body(req);
  const dateOk=(x:unknown)=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&
     Number.isFinite(Date.parse(x+'T12:00:00Z'))&&
     new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
  if(!d||!validId(d.organization)||!validId(d.policyId)||!validId(d.idempotencyKey)||
     !dateOk(d.startDate)||!dateOk(d.endDate)||
     (d.reason!==undefined&&typeof d.reason!=='string')||
     (typeof d.reason==='string'&&d.reason.length>500))
     return fail(400,'INVALID_MULTIDAY_LEAVE_REQUEST');
  return rpcResponse(await rpc('qa_leave_employee_create_range',{
    p_org:d.organization,p_actor:actor,p_policy:d.policyId,
    p_start:d.startDate,p_end:d.endDate,p_reason:typeof d.reason==='string'?d.reason:'',
    p_idempotency:d.idempotencyKey
  }),'request');
 }
 if(path==='timeoff/employee/partial'&&method==='POST'){
  const d=await body(req);
  const dateOk=typeof d?.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d.day)&&
     Number.isFinite(Date.parse(d.day+'T12:00:00Z'))&&
     new Date(d.day+'T12:00:00Z').toISOString().slice(0,10)===d.day;
  const modeOk=['HALF_DAY_AM','HALF_DAY_PM','HOURLY_START','HOURLY_END'].includes(d?.mode);
  const isHourly=d?.mode==='HOURLY_START'||d?.mode==='HOURLY_END';
  const hoursOk=isHourly?
    (typeof d.hours==='number'&&Number.isFinite(d.hours)&&d.hours>=0.5&&d.hours<=12&&
      Number.isInteger(d.hours*60)):d?.hours===null||d?.hours===undefined;
  if(!d||!validId(d.organization)||!validId(d.policyId)||!validId(d.idempotencyKey)||
     !dateOk||!modeOk||!hoursOk||
     (d.reason!==undefined&&typeof d.reason!=='string')||
     (typeof d.reason==='string'&&d.reason.length>500))
     return fail(400,'INVALID_PARTIAL_LEAVE_REQUEST');
  return rpcResponse(await rpc('qa_leave_employee_create_partial',{
    p_org:d.organization,p_actor:actor,p_policy:d.policyId,p_day:d.day,
    p_mode:d.mode,p_hours:isHourly?d.hours:null,
    p_reason:typeof d.reason==='string'?d.reason:'',p_idempotency:d.idempotencyKey
  }),'request');
 }
 if(path==='timeoff/employee/cancel'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!validId(d.requestId)||!validId(d.idempotencyKey)||
    typeof d.reason!=='string'||d.reason.trim().length<6||d.reason.trim().length>500)
    return fail(400,'INVALID_LEAVE_CANCELLATION');
  return rpcResponse(await rpc('qa_leave_cancel_safe',{
    p_org:d.organization,p_actor:actor,p_request:d.requestId,
    p_reason:d.reason.trim(),p_idempotency:d.idempotencyKey
  }),'cancellation');
 }
 if(path==='timeoff/retroactive/queue'&&method==='GET'){
  const org=url.searchParams.get('organization');
  const raw=url.searchParams.get('limit');
  const limit=raw===null?30:/^(?:[1-9]|[1-4][0-9]|50)$/.test(raw)?Number(raw):null;
  if(!validId(org)||limit===null)return fail(400,'INVALID_RETROACTIVE_QUEUE');
  return rpcResponse(await rpc('qa_leave_retroactive_queue',{
   p_org:org,p_actor:actor,p_limit:limit
  }),'retroactive');
 }
 if(path==='timeoff/retroactive/propose'&&method==='POST'){
  const d=await body(req);
  const delta=typeof d?.deltaUnits==='number'?d.deltaUnits:null;
  if(!d||!validId(d.organization)||!validId(d.caseId)||!validId(d.idempotencyKey)||
    delta===null||!Number.isFinite(delta)||Math.abs(delta)>30||
    !Number.isInteger(delta*10000)||
    typeof d.reason!=='string'||d.reason.trim().length<20||d.reason.trim().length>500)
   return fail(400,'INVALID_RETROACTIVE_PROPOSAL');
  return rpcResponse(await rpc('qa_leave_retroactive_propose',{
    p_org:d.organization,p_actor:actor,p_case:d.caseId,
    p_delta:delta,p_reason:d.reason.trim(),p_key:d.idempotencyKey
  }),'proposal');
 }
 if(path==='timeoff/retroactive/sign'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!validId(d.proposalId)||!validId(d.idempotencyKey)||
    !['ENDORSE','REJECT'].includes(d.decision)||
    typeof d.reason!=='string'||d.reason.trim().length<20||d.reason.trim().length>500)
   return fail(400,'INVALID_RETROACTIVE_SIGNOFF');
  return rpcResponse(await rpc('qa_leave_retroactive_sign',{
    p_org:d.organization,p_actor:actor,p_proposal:d.proposalId,
    p_decision:d.decision,p_reason:d.reason.trim(),p_key:d.idempotencyKey
  }),'signoff');
 }
 if(path==='timeoff/document/retention'&&method==='GET'){
  const org=url.searchParams.get('organization');
  if(!validId(org))return fail(400,'INVALID_RETENTION_REPORT');
  return rpcResponse(await rpc('qa_leave_document_retention_report',{
   p_org:org,p_actor:actor
  }),'retention');
 }
 if(path==='timeoff/document/retention'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!validId(d.idempotencyKey)||
    !Number.isInteger(d.days)||d.days<30||d.days>10950||
    typeof d.legalHold!=='boolean'||
    typeof d.reason!=='string'||d.reason.trim().length<20||d.reason.trim().length>500)
   return fail(400,'INVALID_RETENTION_POLICY');
  return rpcResponse(await rpc('qa_leave_document_retention_set',{
   p_org:d.organization,p_actor:actor,p_days:d.days,p_hold:d.legalHold,
   p_reason:d.reason.trim(),p_key:d.idempotencyKey
  }),'retention');
 }
 if(path==='timeoff/exception/cases'&&method==='GET'){
  const org=url.searchParams.get('organization'),limit=readLimit(url.searchParams.get('limit'),30);
  if(!validId(org)||limit===null)return fail(400,'INVALID_EXCEPTION_CASE_LIST');
  return rpcResponse(await rpc('qa_leave_exception_list',{
    p_org:org,p_actor:actor,p_limit:limit
  }),'cases');
 }
 if(path==='timeoff/exception/cases'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!validId(d.requestId)||!validId(d.idempotencyKey)||
   !['MEDICAL_DOCUMENT_CORRECTION','LEAVE_ALREADY_STARTED','ATTENDANCE_DISCREPANCY'].includes(d.kind)||
   typeof d.explanation!=='string'||d.explanation.trim().length<12||d.explanation.trim().length>500)
   return fail(400,'INVALID_EXCEPTION_CASE');
  return rpcResponse(await rpc('qa_leave_exception_create',{
    p_org:d.organization,p_actor:actor,p_request:d.requestId,p_kind:d.kind,
    p_explanation:d.explanation.trim(),p_idempotency:d.idempotencyKey
  }),'case');
 }
 if(path==='timeoff/exception/review'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!validId(d.caseId)||!validId(d.idempotencyKey)||
     !['REQUEST_INFORMATION','ESCALATE_MANUAL_CORRECTION','CLOSE_WITHOUT_CHANGE'].includes(d.action)||
     typeof d.note!=='string'||d.note.trim().length<12||d.note.trim().length>500)
     return fail(400,'INVALID_EXCEPTION_CASE_REVIEW');
  return rpcResponse(await rpc('qa_leave_exception_review',{
    p_org:d.organization,p_actor:actor,p_case:d.caseId,p_action:d.action,
    p_note:d.note.trim(),p_idempotency:d.idempotencyKey
  }),'review');
 }
 if(path==='timeoff/employee/replace-partial'&&method==='POST'){
  const d=await body(req);
  const goodDate=(s:unknown)=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
    Number.isFinite(Date.parse(s+'T12:00:00Z'))&&
    new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
  const modeOk=['HALF_DAY_AM','HALF_DAY_PM','HOURLY_START','HOURLY_END'].includes(d?.mode);
  const hourly=d?.mode==='HOURLY_START'||d?.mode==='HOURLY_END';
  const hoursOk=hourly?
    typeof d?.hours==='number'&&Number.isFinite(d.hours)&&d.hours>=0.5&&d.hours<=12&&Number.isInteger(d.hours*60):
    d?.hours===null||d?.hours===undefined;
  if(!d||!validId(d.organization)||!validId(d.oldRequestId)||!validId(d.idempotencyKey)||
    !goodDate(d.newDay)||!modeOk||!hoursOk||
    typeof d.reason!=='string'||d.reason.length>500)
    return fail(400,'INVALID_PARTIAL_REPLACEMENT');
  return rpcResponse(await rpc('qa_leave_replace_partial',{
    p_org:d.organization,p_actor:actor,p_old_request:d.oldRequestId,
    p_new_day:d.newDay,p_new_mode:d.mode,p_new_hours:hourly?d.hours:null,
    p_reason:d.reason,p_idempotency:d.idempotencyKey
  }),'replacement');
 }
 if(path==='timeoff/employee/replace'&&method==='POST'){
  const d=await body(req);
  const dateOk=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&
    Number.isFinite(Date.parse(v+'T12:00:00Z'))&&
    new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
  if(!d||!validId(d.organization)||!validId(d.oldRequestId)||!validId(d.idempotencyKey)||
     !dateOk(d.newStart)||!dateOk(d.newEnd)||!['DAY','RANGE','CALENDAR'].includes(d.kind)||
     typeof d.reason!=='string'||d.reason.length>500)
    return fail(400,'INVALID_LEAVE_REPLACEMENT');
  return rpcResponse(await rpc('qa_leave_replace_full_day',{
    p_org:d.organization,p_actor:actor,p_old_request:d.oldRequestId,
    p_new_start:d.newStart,p_new_end:d.newEnd,p_kind:d.kind,
    p_reason:d.reason,p_idempotency:d.idempotencyKey
  }),'replacement');
 }
 if(path==='timeoff/employee/requests'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!validId(d.policyId)||
     !validId(d.idempotencyKey)||typeof d.day!=='string'||
     !/^\d{4}-\d{2}-\d{2}$/.test(d.day)||
     !Number.isFinite(Date.parse(d.day+'T12:00:00Z'))||
     new Date(d.day+'T12:00:00Z').toISOString().slice(0,10)!==d.day||
     (d.reason!==undefined&&typeof d.reason!=='string')||
     (typeof d.reason==='string'&&d.reason.length>500))
    return fail(400,'INVALID_EMPLOYEE_LEAVE_REQUEST');
  return rpcResponse(await rpc('qa_leave_employee_create_one_day',{
    p_org:d.organization,p_actor:actor,p_policy:d.policyId,p_day:d.day,
    p_reason:typeof d.reason==='string'?d.reason:'',p_idempotency:d.idempotencyKey
  }),'request');
 }
 if(path==='timeoff/approvals'&&method==='GET'){
  const org=url.searchParams.get('organization');
  const rawBefore=url.searchParams.get('beforeCreated'),beforeId=url.searchParams.get('beforeId');
  const limit=readLimit(url.searchParams.get('limit'),30);
  const beforeCreated=rawBefore&&rawBefore.length<=45&&Number.isFinite(Date.parse(rawBefore))?new Date(rawBefore).toISOString():null;
  if(!validId(org)||limit===null||(rawBefore!==null)!==(beforeId!==null)||
      (rawBefore!==null&&(!beforeCreated||!validId(beforeId))))
    return fail(400,'INVALID_APPROVAL_INBOX_QUERY');
  const r=await rpc('qa_leave_approval_inbox',{
    p_org:org,p_actor:actor,p_limit:limit,p_before_created:beforeCreated,p_before_id:beforeId
  });
  if(r.unavailable)return fail(503,'QA_BACKEND_UNAVAILABLE');
  if(r.forbidden)return fail(404,'NOT_FOUND_OR_NOT_ALLOWED');
  if(!Array.isArray(r.value))return fail(503,'QA_BACKEND_UNAVAILABLE');
  const last=r.value.at(-1) as Data|undefined;
  return ok({approvals:r.value,nextCursor:r.value.length===limit&&last?{
    beforeCreated:last.created_at,beforeId:last.request_id}:null});
 }
 if(path==='timeoff/decide'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!validId(d.requestId)||!validId(d.idempotencyKey)||
    (d.action!=='APPROVE'&&d.action!=='REJECT')||
    (d.reason!==undefined&&typeof d.reason!=='string')||
    (typeof d.reason==='string'&&d.reason.length>1000)||
    (d.action==='REJECT'&&(!d.reason||typeof d.reason!=='string'||d.reason.trim().length<3)))
    return fail(400,'INVALID_APPROVAL_DECISION');
  return rpcResponse(await rpc('qa_leave_approval_decide',{
    p_org:d.organization,p_request:d.requestId,p_actor:actor,p_action:d.action,
    p_reason:typeof d.reason==='string'?d.reason:'',p_idempotency:d.idempotencyKey
  }),'decision');
 }
 if(path==='timeoff/requests'&&method==='GET'){
  const org=url.searchParams.get('organization'),employee=url.searchParams.get('employee');
  const beforeRaw=url.searchParams.get('beforeCreated'),beforeId=url.searchParams.get('beforeId');
  const limit=readLimit(url.searchParams.get('limit'),30);
  const beforeCreated=beforeRaw&&beforeRaw.length<=45&&Number.isFinite(Date.parse(beforeRaw))?new Date(beforeRaw).toISOString():null;
  if(!validId(org)||!validId(employee)||limit===null||(beforeRaw!==null)!==(beforeId!==null)||(beforeRaw!==null&&(!beforeCreated||!validId(beforeId))))return fail(400,'INVALID_LEAVE_QUERY');
  const r=await rpc('qa_leave_request_list',{p_org:org,p_actor:actor,p_employee:employee,p_limit:limit,p_before_created:beforeCreated,p_before_id:beforeId});
  if(r.unavailable)return fail(503,'QA_BACKEND_UNAVAILABLE');if(r.forbidden)return fail(404,'NOT_FOUND_OR_NOT_ALLOWED');
  if(!Array.isArray(r.value))return fail(503,'QA_BACKEND_UNAVAILABLE');
  const last=r.value.at(-1) as Data|undefined;
  return ok({requests:r.value,nextCursor:r.value.length===limit&&last?{beforeCreated:last.created_at,beforeId:last.id}:null});
 }
 if(path==='company/slack/delivery'&&method==='GET'){
  const org=url.searchParams.get('organization');
  if(!validId(org))return fail(400,'INVALID_ORGANIZATION');
  return rpcResponse(await rpc('qa_slack_delivery_summary',{p_org:org,p_actor:actor}),'delivery');
 }
 if(path==='company/overview'&&method==='GET'){
  const org=url.searchParams.get('organization');
  if(!validId(org))return fail(400,'INVALID_ORGANIZATION');
  return rpcResponse(await rpc('qa_company_integration_overview',{p_org:org,p_actor:actor}),'overview');
 }
 if(path==='messages'&&method==='GET'){
  const org=url.searchParams.get('organization'),team=url.searchParams.get('team');
  const rawBefore=url.searchParams.get('beforeCreated'),beforeId=url.searchParams.get('beforeId');
  const limit=readLimit(url.searchParams.get('limit'),30);
  const beforeCreated=rawBefore&&rawBefore.length<=45&&Number.isFinite(Date.parse(rawBefore))?new Date(rawBefore).toISOString():null;
  if(!validId(org)||(team!==null&&!validId(team))||limit===null||(rawBefore!==null)!==(beforeId!==null)||(rawBefore!==null&&(!beforeCreated||!validId(beforeId))))return fail(400,'INVALID_MESSAGE_QUERY');
  const r=await rpc('read_company_messages',{p_org:org,p_team:team,p_actor:actor,p_limit:limit,p_before_created:beforeCreated,p_before_id:beforeId});
  if(r.unavailable)return fail(503,'QA_BACKEND_UNAVAILABLE');if(r.forbidden)return fail(404,'NOT_FOUND_OR_NOT_ALLOWED');
  if(!Array.isArray(r.value))return fail(503,'QA_BACKEND_UNAVAILABLE');
  const last=r.value.at(-1) as Data|undefined;
  return ok({messages:r.value,nextCursor:r.value.length===limit&&last?{beforeCreated:last.created_at,beforeId:last.id}:null});
 }

 if(path==='company/setup'&&method==='GET'){
  const org=url.searchParams.get('organization');
  if(!validId(org))return fail(400,'INVALID_ORGANIZATION');
  const r=await rpc('qa_company_integration_overview',{p_org:org,p_actor:actor});
  if(r.unavailable)return fail(503,'QA_BACKEND_UNAVAILABLE');
  if(r.forbidden)return fail(404,'NOT_FOUND_OR_NOT_ALLOWED');
  if(!r.value||typeof r.value!=='object'||Array.isArray(r.value))return fail(503,'QA_BACKEND_UNAVAILABLE');
  const v=r.value as Data;
  return ok({step:v.setupStep??0,updatedAt:v.setupUpdatedAt??null});
 }
 if(path==='messages/remove'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!validId(d.messageId))return fail(400,'INVALID_MESSAGE_REMOVAL');
  return rpcResponse(await rpc('remove_company_message',{p_org:d.organization,p_actor:actor,p_id:d.messageId}),'removed');
 }
 if(path==='mentoring/action'&&method==='POST'){
  const d=await body(req);
  if(!d||typeof d.action!=='string')return fail(400,'INVALID_MENTORING_ACTION');
  // This gateway never confirms money, marks payments or activates modules.
  const allowed=['owner_profile','slot','close_slot','request','cancel','decline','complete'];
  if(!allowed.includes(d.action))return fail(403,'ACTION_NOT_ENABLED');
  const a=d.action,target=d.target??null,requestId=d.requestId??null;
  const needsTarget=['close_slot','request','cancel','decline','complete'].includes(a);
  if((target!==null&&!validId(target))||(needsTarget&&!validId(target))||
    (requestId!==null&&!validId(requestId))||(a==='request'&&!validId(requestId)))
    return fail(400,'INVALID_MENTORING_IDENTIFIERS');
  const name=typeof d.name==='string'?d.name.trim():'';
  const bio=typeof d.bio==='string'?d.bio.trim():'';
  const topic=typeof d.topic==='string'?d.topic.trim():'';
  if(name.length>60||bio.length>1500||topic.length>1500)return fail(400,'INVALID_TEXT');
  let langs:string[]=['es'];
  if(a==='owner_profile'){
    if(d.consent!==true||name.length<3||/[@<>]/.test(name)||bio.length<20||
      !Array.isArray(d.languages)||d.languages.length<1||d.languages.length>4||
      !d.languages.every((x:unknown)=>typeof x==='string'&&['es','en','pt','fr'].includes(x))||
      new Set(d.languages).size!==d.languages.length)return fail(400,'INVALID_MENTOR_PROFILE');
    langs=d.languages as string[];
  }
  let startsAt:string|null=null;
  if(a==='slot'){
    const raw=d.startsAt;
    if(typeof raw!=='string'||raw.length>45||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(raw))
      return fail(400,'INVALID_SLOT_DATE');
    const ms=Date.parse(raw);
    if(!Number.isFinite(ms))return fail(400,'INVALID_SLOT_DATE');
    startsAt=new Date(ms).toISOString();
  }
  if(a==='request'&&topic.length<10)return fail(400,'INVALID_TOPIC');
  return rpcResponse(await rpc('mentoring_action',{
    p_actor:actor,p_action:a,p_target:target,p_request:requestId,
    p_name:name,p_bio:bio,p_languages:langs,p_start:startsAt,p_topic:topic,
    p_reference:'',p_url:'',p_consent:a==='owner_profile'&&d.consent===true
  }),'id');
 }
 if(path==='marketing/status'&&method==='GET'){
  return rpcResponse(await rpc('qa_nara_marketing_status',{p_actor:actor}),'marketing');
 }
 if(path==='company/setup'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||!Number.isInteger(d.expectedStep)||!Number.isInteger(d.step)||(d.expectedStep as number)<0||(d.expectedStep as number)>4||(d.step as number)<1||(d.step as number)>4||(d.step as number)>(d.expectedStep as number)+1)return fail(400,'INVALID_SETUP_COMMAND');
  return rpcResponse(await rpc('save_organization_setup_draft',{p_org:d.organization,p_actor:actor,p_expected_step:d.expectedStep,p_step:d.step}),'step');
 }
 if(path==='messages'&&method==='POST'){
  const d=await body(req);
  if(!d||!validId(d.organization)||(d.team!=null&&!validId(d.team))||!validId(d.requestId)||typeof d.body!=='string'||d.body.trim().length<1||d.body.length>4000)return fail(400,'INVALID_MESSAGE');
  return rpcResponse(await rpc('send_company_message',{p_org:d.organization,p_team:d.team??null,p_actor:actor,p_request:d.requestId,p_body:d.body}),'id');
 }
 return fail(404,'NOT_FOUND');
});
