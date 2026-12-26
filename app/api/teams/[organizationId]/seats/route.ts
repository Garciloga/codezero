import {observeOperation} from "../../../../../lib/operation-observability";
import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../../lib/workspace-sandbox';
import {deliverCompanyInvitation} from '../../../../../lib/company-invitation-delivery';
import {operationsCompany} from '../../../../../lib/operations-server';
import {validImportEmail,IMPORT_ROLES} from '../../../../../lib/team-import';
const REASONS=['left_company','role_change','other'];
const KNOWN=['SELF','OWNER','INACTIVE','SUCCESSOR_INVALID','SEAT_LIMIT','ALREADY_MEMBER','INVITATION_EXISTS','INVALID_MANAGER','HIERARCHY_CYCLE','ATTENDANCE_SESSION_OPEN'];
/** BILL-SEAT-01 · LIC-02 · OFF-01: offboarding, reassignment and releasing reserved seats. */
async function handlePOST(req:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params;
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await operationsCompany(org);if(!session)return new Response(null,{status:404});
 const rate=await consumeRateLimit('company-seats:'+session.user.id,30,600);if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,4000);}catch{return new Response(null,{status:413});}
 const text=(k:string)=>String(form.get(k)??'').trim(),action=text('action'),target=text('user_id'),admin=createAdminSupabase(),actor=session.user.id;
 let result;
 if(action==='offboard'){
  const successor=text('successor_id')||null,reason=text('reason');
  if(!isUuid(target)||(successor&&!isUuid(successor))||!REASONS.includes(reason)||form.get('confirm')!=='1')return new Response(null,{status:400});
  result=await admin.rpc('offboard_company_member',{p_org:org,p_actor:actor,p_target:target,p_successor:successor,p_reason:reason});
 }else if(action==='reassign'){
  const email=text('email').toLowerCase(),role=text('role'),team=text('team_id')||null;
  if(!isUuid(target)||!validImportEmail(email)||!(IMPORT_ROLES as readonly string[]).includes(role)||(team&&!isUuid(team))||form.get('confirm')!=='1')return new Response(null,{status:400});
  result=await admin.rpc('reassign_company_seat',{p_org:org,p_actor:actor,p_target:target,p_email:email,p_role:role,p_team:team});
  if(!result.error&&typeof result.data==='string')await deliverCompanyInvitation(result.data,actor);
 }else if(action==='release'){
  const invitation=text('invitation_id');if(!isUuid(invitation))return new Response(null,{status:400});
  result=await admin.rpc('revoke_company_invitation',{p_org:org,p_actor:actor,p_invite:invitation});
 }else return new Response(null,{status:400});
 const code=result.error?KNOWN.find(c=>result.error?.message?.includes(c))??'FAILED':'saved';
 return NextResponse.redirect(new URL(`/teams/${org}/licenses?result=${code}`,process.env.NEXT_PUBLIC_APP_URL??req.url),303);
}

export const POST=observeOperation("team",handlePOST,true);
