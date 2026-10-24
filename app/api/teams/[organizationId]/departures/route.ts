import {createAdminSupabase} from '../../../../../lib/admin';
import {departureContext,departureSnapshot} from '../../../../../lib/company-departures-server';
import {boundedForm} from '../../../../../lib/bounded-form';
import {isUuid,trustedWorkspaceMutation} from '../../../../../lib/workspace-sandbox';
import {validDepartureDate} from '../../../../../lib/company-lifecycle-policy.mjs';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {after} from 'next/server';
import {applyDueDepartures} from '../../../../../lib/company-renewals';
const headers={'Cache-Control':'private, no-store'};
type C={params:Promise<{organizationId:string}>};
export async function GET(_req:Request,{params}:C){const {organizationId:org}=await params,s=await departureContext(org);if(!s)return new Response(null,{status:404,headers});try{return Response.json(await departureSnapshot(org,s),{headers})}catch{return Response.json({error:'UNAVAILABLE'},{status:503,headers})}}
export async function POST(req:Request,{params}:C){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const {organizationId:org}=await params,s=await departureContext(org);if(!s)return new Response(null,{status:404});
 const rate=await consumeRateLimit('departures:'+s.user.id,30,600);if(!rate.allowed)return new Response(null,{status:429});
 let f:FormData;try{f=await boundedForm(req,8000)}catch{return new Response(null,{status:413})}
 const v=(key:string)=>String(f.get(key)??''),action=v('action'),admin=createAdminSupabase();let result;
 if(action==='schedule'){
  const target=v('target_id'),successor=v('successor_id'),effective=v('effective_at'),zone=v('time_zone'),request=v('request_id'),disposition=v('disposition'),note=v('note');
  if(!isUuid(target)||!isUuid(successor)||!isUuid(request)||!validDepartureDate(effective,zone)||!['reserve','release_at_renewal'].includes(disposition)||note.length>500||f.get('confirm_access')!=='1'||f.get('confirm_seat')!=='1'||f.get('confirm_handoff')!=='1')return new Response(null,{status:400});
  result=await admin.rpc('schedule_company_departure',{p_org:org,p_actor:s.user.id,p_target:target,p_successor:successor,p_effective:effective,p_zone:zone,p_disposition:disposition,p_note:note,p_request:request,p_contract_version:v('contract_version')});
  if(!result.error)after(async()=>{try{await applyDueDepartures()}catch{console.error('{"type":"departure_worker_unavailable"}')}});
 }else if(action==='cancel'){
  if(!isUuid(v('id'))||!Number.isSafeInteger(Number(v('version'))))return new Response(null,{status:400});
  result=await admin.rpc('cancel_company_departure',{p_org:org,p_actor:s.user.id,p_id:v('id'),p_version:Number(v('version'))});
 }else if(['reserve','release','reassign'].includes(action)){
  if(!isUuid(v('id'))||!isUuid(v('request_id'))||!Number.isSafeInteger(Number(v('version')))||f.get('confirm_seat')!=='1')return new Response(null,{status:400});
  result=await admin.rpc('change_reserved_company_seat',{p_org:org,p_actor:s.user.id,p_id:v('id'),p_version:Number(v('version')),p_action:action,p_request:v('request_id'),p_email:v('email')||null,p_role:'learner',p_team:null});
 }else if(action==='grant'){
  if(!s.manager||!isUuid(v('user_id'))||!isUuid(v('team_id')))return new Response(null,{status:403});
  result=await admin.rpc('set_company_offboard_grant',{p_org:org,p_actor:s.user.id,p_user:v('user_id'),p_team:v('team_id'),p_allow:f.get('allow')==='1'});
 }else return new Response(null,{status:400});
 if(result.error){const code=['CONTRACT_CHANGED','VERSION_OR_STATE_CONFLICT','RENEWAL_BUSY','RENEWAL_LOCKED','SUCCESSOR_INVALID','IDEMPOTENCY_CONFLICT','OWNER_OR_INACTIVE'].find(k=>result.error.message?.includes(k))??'CHANGE_REJECTED';return Response.json({error:code},{status:409,headers})}
 return Response.json({ok:true},{headers});
}
