import {internalCenterEnabled} from '../../../../lib/internal-feature';
import {createAdminSupabase,requireOwner} from '../../../../lib/admin';
import {getServerUser} from '../../../../lib/supabase-server';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {validInternalRole,validPermission} from '../../../../lib/internal-access';
import {validInvitationEmail} from '../../../../lib/workspace-sandbox';
import {isEmailDeliveryRateLimited} from '../../../../lib/auth-invitation-error';

export async function POST(req:Request) {
 if(!internalCenterEnabled())return Response.json({error:'NOT_FOUND'},{status:404});
  if(!isTrustedBrowserRequest(req))return Response.json({error:'INVALID_ORIGIN'},{status:403});
  const {data:{user}}=await getServerUser();
  if(!user)return Response.json({error:'UNAUTHENTICATED'},{status:401});
  try{await requireOwner(user.id);}catch{return Response.json({error:'FORBIDDEN'},{status:403});}
  const limit=await consumeRateLimit('staff-management:'+user.id,15,3600);
  if(!limit.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
  const form=await boundedForm(req,4096).catch(()=>null);
  if(!form)return Response.json({error:'INVALID_REQUEST'},{status:400});
  const action=String(form.get('action')??'');
  const admin=createAdminSupabase();
  if(action==='invite'){
    const email=String(form.get('email')??'').trim().toLowerCase();
    const name=String(form.get('full_name')??'').trim();
    const role=String(form.get('role_key')??'');
    if(!validInvitationEmail(email)||name.length<2||name.length>100||!validInternalRole(role))return Response.json({error:'INVALID_REQUEST'},{status:400});
    const {data:existing,error:checkError}=await admin.from('profiles').select('id').ilike('email',email).maybeSingle();
    if(checkError)return Response.json({error:'LOOKUP_FAILED'},{status:500});
    if(existing)return Response.json({error:'EXISTING_ACCOUNT_REQUIRES_REVIEW'},{status:409});
    // Collaborators receive a free profile only for Auth; they do not receive Stripe billing or company seats.
    const {data:invited,error:inviteError}=await admin.auth.admin.inviteUserByEmail(email,{data:{full_name:name},redirectTo:new URL('/login',process.env.NEXT_PUBLIC_APP_URL!).toString()});
    if(inviteError||!invited?.user){
      const throttled=isEmailDeliveryRateLimited(inviteError);
      return Response.json({error:throttled?'EMAIL_RATE_LIMITED':'INVITE_FAILED'},{status:throttled?429:409});
    }
    // One PostgreSQL transaction: profile grant, staff role and both audit events.
    // Auth invitation happens first (external service), so compensate if the DB fails.
    const {error:staffError}=await admin.rpc('platform_complete_staff_invitation',{
      p_actor:user.id,p_target:invited.user.id,p_name:name,p_role:role
    });
    if(staffError){
      const {error:cleanupError}=await admin.auth.admin.deleteUser(invited.user.id);
      return Response.json({error:cleanupError?'INVITATION_RECOVERY_REQUIRED':'INVITATION_NOT_COMPLETED'},{status:500});
    }
    return Response.redirect(new URL('/internal/team?updated=1',req.url),303);
  }
  const target=String(form.get('user_id')??'');
  if(!/^[0-9a-f-]{36}$/i.test(target)||target===user.id)return Response.json({error:'INVALID_TARGET'},{status:400});
  const {data:profile,error:profileError}=await admin.from('profiles').select('id,role,deleted_at').eq('id',target).maybeSingle();
  if(profileError||!profile||profile.role==='owner'||profile.deleted_at)return Response.json({error:'INVALID_TARGET'},{status:403});
  // DB-owned state transition and audit share one transaction. The owner and target
  // checks above are repeated inside the RPC as defense-in-depth.
  if(['role','revoke','grant_role','revoke_role','permission'].includes(action)){
    const role=String(form.get('role_key')??'');
    const permission=String(form.get('permission_key')??'');
    const effect=String(form.get('effect')??'');
    if(['role','grant_role','revoke_role'].includes(action)&&!validInternalRole(role))return Response.json({error:'INVALID_ROLE'},{status:400});
    if(action==='permission'&&(!validPermission(permission)||!['allow','deny','inherit'].includes(effect)))return Response.json({error:'INVALID_PERMISSION'},{status:400});
    // No customer-grant illusion while the old customer APIs use a separate policy model.
    if(action==='permission'&&permission.startsWith('customer.')&&effect==='allow')return Response.json({error:'CUSTOMER_GRANTS_NOT_ENABLED'},{status:409});
    const {error}=await admin.rpc('platform_apply_staff_change',{
      p_actor:user.id,p_target:target,p_action:action,
      p_role:role||null,p_permission:permission||null,p_effect:effect||null
    });
    if(error)return Response.json({error:'STAFF_CHANGE_REJECTED'},{status:409});
    return Response.redirect(new URL('/internal/team?updated=1',req.url),303);
  }
  return Response.json({error:'UNKNOWN_ACTION'},{status:400});
}
