import {createAdminSupabase,requireOwner} from '../../../../lib/admin';
import {getServerUser} from '../../../../lib/supabase-server';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {validInternalRole,validPermission} from '../../../../lib/internal-access';
import {validInvitationEmail} from '../../../../lib/workspace-sandbox';

export async function POST(req:Request) {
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
    if(inviteError||!invited?.user)return Response.json({error:'INVITE_FAILED'},{status:409});
    const {error:grantError}=await admin.rpc('owner_grant_user_access',{p_actor:user.id,p_target:invited.user.id,p_name:name,p_plan:'free'});
    if(grantError)return Response.json({error:'PROFILE_PENDING_STAFF_NOT_GRANTED'},{status:500});
    const {error:staffError}=await admin.from('platform_staff').insert({user_id:invited.user.id,role_key:role,active:true,created_by:user.id});
    if(staffError)return Response.json({error:'STAFF_GRANT_PENDING'},{status:500});
    await admin.from('admin_audit_log').insert({actor_user_id:user.id,action:'staff_invited',target_type:'platform_staff',target_id:invited.user.id,metadata:{role_key:role}});
    return Response.redirect(new URL('/internal/team?updated=1',req.url),303);
  }
  const target=String(form.get('user_id')??'');
  if(!/^[0-9a-f-]{36}$/i.test(target)||target===user.id)return Response.json({error:'INVALID_TARGET'},{status:400});
  const {data:profile,error:profileError}=await admin.from('profiles').select('id,role,deleted_at').eq('id',target).maybeSingle();
  if(profileError||!profile||profile.role==='owner'||profile.deleted_at)return Response.json({error:'INVALID_TARGET'},{status:403});
  if(action==='role'||action==='revoke'){
    const {data:staff}=await admin.from('platform_staff').select('user_id,role_key,active').eq('user_id',target).maybeSingle();
    if(!staff)return Response.json({error:'NOT_STAFF'},{status:404});
    const nextRole=action==='role'?String(form.get('role_key')??''):staff.role_key;
    if(!validInternalRole(nextRole))return Response.json({error:'INVALID_ROLE'},{status:400});
    const {error}=await admin.from('platform_staff').update({role_key:nextRole,active:action==='revoke'?false:true,updated_at:new Date().toISOString()}).eq('user_id',target);
    if(error)return Response.json({error:'UPDATE_FAILED'},{status:500});
    await admin.from('admin_audit_log').insert({actor_user_id:user.id,action:action==='revoke'?'staff_revoked':'staff_role_updated',target_type:'platform_staff',target_id:target,metadata:{before:staff,role_key:nextRole}});
    return Response.redirect(new URL('/internal/team?updated=1',req.url),303);
  }
  if(action==='grant_role'||action==='revoke_role'){
    const role=String(form.get('role_key')??'');
    if(!validInternalRole(role))return Response.json({error:'INVALID_ROLE'},{status:400});
    const {data:staff,error:staffLookup}=await admin.from('platform_staff').select('role_key,active').eq('user_id',target).maybeSingle();
    if(staffLookup||!staff?.active)return Response.json({error:'ACTIVE_STAFF_REQUIRED'},{status:403});
    if(role===staff.role_key)return Response.json({error:'PRIMARY_ROLE_CANNOT_BE_DUPLICATED'},{status:409});
    const mutation=action==='grant_role'
      ?await admin.from('platform_staff_role_grants').upsert({user_id:target,role_key:role,granted_by:user.id},{onConflict:'user_id,role_key'})
      :await admin.from('platform_staff_role_grants').delete().eq('user_id',target).eq('role_key',role);
    if(mutation.error)return Response.json({error:'ROLE_ASSIGNMENT_FAILED'},{status:500});
    const {error:logged}=await admin.from('admin_audit_log').insert({actor_user_id:user.id,
       action:action==='grant_role'?'staff_additional_role_granted':'staff_additional_role_revoked',
       target_type:'platform_staff',target_id:target,metadata:{role_key:role}});
    if(logged)return Response.json({error:'AUDIT_FAILED_REVIEW_ASSIGNMENT'},{status:500});
    return Response.redirect(new URL('/internal/team?updated=1',req.url),303);
  }
  if(action==='permission'){
    const key=String(form.get('permission_key')??'');
    const effect=String(form.get('effect')??'');
    if(!validPermission(key)||!['allow','deny','inherit'].includes(effect))return Response.json({error:'INVALID_PERMISSION'},{status:400});
    const {data:staff}=await admin.from('platform_staff').select('active').eq('user_id',target).maybeSingle();
    if(key.startsWith('finance.')||key.startsWith('staff.')||key.startsWith('support.')||key.startsWith('cs.')||key.startsWith('sales.')||key.startsWith('marketing.')||key.startsWith('academic.')||key.startsWith('engineering.')||key.startsWith('security.')){
      if(!staff?.active&&effect==='allow')return Response.json({error:'INTERNAL_PERMISSIONS_REQUIRE_STAFF'},{status:403});
    }
    const result=effect==='inherit'
      ?await admin.from('platform_permission_overrides').delete().eq('user_id',target).eq('permission_key',key)
      :await admin.from('platform_permission_overrides').upsert({user_id:target,permission_key:key,effect,updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:'user_id,permission_key'});
    if(result.error)return Response.json({error:'PERMISSION_FAILED'},{status:500});
    await admin.from('admin_audit_log').insert({actor_user_id:user.id,action:'user_permission_changed',target_type:'profile',target_id:target,metadata:{permission:key,effect}});
    return Response.redirect(new URL('/internal/team?updated=1',req.url),303);
  }
  return Response.json({error:'UNKNOWN_ACTION'},{status:400});
}
