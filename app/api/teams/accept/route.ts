import { NextResponse } from "next/server";
import { workspaceUser } from "../../../../lib/workspace-server";
import { createAdminSupabase } from "../../../../lib/admin";
import { workspaceEnabled, trustedWorkspaceMutation } from "../../../../lib/workspace-sandbox";
import { boundedForm } from "../../../../lib/bounded-form";
import {readCompanyInvitationAcceptance} from "../../../../lib/company-invitation-acceptance";
import {consumeRateLimit} from "../../../../lib/rate-limit";
export async function POST(req: Request) {
  if (!workspaceEnabled()) return new Response(null,{status:404});
  if (!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL)) return new Response(null,{status:403});
  const context = await workspaceUser();
  if (!context?.user.email || !context.user.email_confirmed_at) return new Response(null,{status:401});
  const rate=await consumeRateLimit('company-invite-accept:'+context.user.id,10,3600);
  if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
  let form:FormData;
  try {form=await boundedForm(req,4096);}
  catch(e){return new Response(null,{status:e instanceof Error&&e.message==='FORM_TOO_LARGE'?413:400});}
  const input=readCompanyInvitationAcceptance(form);
  if(!input)return new Response(null,{status:400});
  const {data,error} = await createAdminSupabase().rpc("accept_workspace_invitation",{p_invite:input.invitation_id,p_actor:context.user.id,p_verified_email:context.user.email,p_name:input.display_name});
  return NextResponse.redirect(new URL(error?"/teams?result=invite_failed":`/teams/${data}`,process.env.NEXT_PUBLIC_APP_URL ?? req.url),303);
}
