import {NextResponse} from 'next/server';
import {workspaceUser} from '../../../../lib/workspace-server';
import {companyContext} from '../../../../lib/company-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {companyMemberLifecycleEnabled} from '../../../../lib/company-member-lifecycle-feature';
import {parseCompanyMemberLifecycle,companyMemberLifecycleError} from '../../../../lib/company-member-lifecycle';
export async function POST(req:Request){
 // QA-only until authenticated end-to-end certification and explicit promotion.
 if(!companyMemberLifecycleEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const limit=await consumeRateLimit('company-lifecycle:'+session.user.id,30,600);if(!limit.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,4096);}catch(error){return new Response(null,{status:error instanceof Error&&error.message==='FORM_TOO_LARGE'?413:400});}
 const input=parseCompanyMemberLifecycle(form);if(!input)return new Response(null,{status:400});
 const context=await companyContext(input.organizationId);if(!context?.manager)return new Response(null,{status:403});
 try{
  const {error}=await createAdminSupabase().rpc('change_company_member_state',{
   p_org:input.organizationId,p_actor:session.user.id,p_target:input.targetId,p_action:input.action,p_reason:input.reason,p_manager:input.managerId,
  });
  if(error){const safe=companyMemberLifecycleError(error.message);
   if(req.headers.get('accept')?.includes('text/html'))return NextResponse.redirect(new URL(`/teams/${input.organizationId}/lifecycle?result=failed`,req.url),303);
   return Response.json({error:safe.code},{status:safe.status});}
 }catch{
  if(req.headers.get('accept')?.includes('text/html'))return NextResponse.redirect(new URL(`/teams/${input.organizationId}/lifecycle?result=failed`,req.url),303);
  return Response.json({error:'MEMBER_UPDATE_UNAVAILABLE'},{status:503});}
 return NextResponse.redirect(new URL(`/teams/${input.organizationId}/lifecycle?result=saved`,req.url),303);
}
