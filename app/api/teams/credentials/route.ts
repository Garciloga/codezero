import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {parseCredentialForm} from '../../../../lib/internal-credentials';

const KNOWN=['SELF_AWARD','FORBIDDEN_TARGET','FORBIDDEN','NOT_FOUND','NOT_CURRENT','REASON_REQUIRED','INVALID_ACTIVITIES'];
/** B3.5: define, award/renew and revoke internal credentials. Rules are enforced again in SQL. */
export async function POST(req:Request){
 if(!workspaceEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('credentials:'+session.user.id,60,600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,20000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),action=String(form.get('action')??'');if(!isUuid(org))return new Response(null,{status:400});
 const admin=createAdminSupabase(),actor=session.user.id;
 const back=(p:Record<string,string>)=>{const u=new URL(`/teams/${org}/credentials`,req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 const fail=(e:{message?:string;code?:string})=>back({error:e.code==='23505'?'DUPLICATE_NAME':KNOWN.find(k=>e.message?.includes(k))??'SAVE_FAILED'});
 if(action==='define'){
  const input=parseCredentialForm({name:form.get('name'),description:form.get('description'),months:form.get('validity_months'),activities:form.getAll('activity')});
  if(!input)return back({error:'INVALID_CREDENTIAL'});
  const {error}=await admin.rpc('define_internal_credential',{p_org:org,p_actor:actor,p_name:input.name,p_description:input.description,p_months:input.months,p_activities:input.activities});
  return error?fail(error):back({done:'define'});
 }
 if(action==='award'){
  const credential=String(form.get('credential_id')??''),user=String(form.get('user_id')??''),note=String(form.get('evidence_note')??'').trim();
  if(!isUuid(credential)||!isUuid(user))return new Response(null,{status:400});
  if(note.length<10||note.length>2000)return back({error:'NOTE_REQUIRED'});
  const {error}=await admin.rpc('award_internal_credential',{p_org:org,p_actor:actor,p_credential:credential,p_user:user,p_note:note});
  return error?fail(error):back({done:'award'});
 }
 if(action==='revoke'){
  const award=String(form.get('award_id')??''),reason=String(form.get('reason')??'').trim().slice(0,500);
  if(!isUuid(award))return new Response(null,{status:400});
  const {error}=await admin.rpc('revoke_internal_credential',{p_org:org,p_actor:actor,p_award:award,p_reason:reason});
  return error?fail(error):back({done:'revoke'});
 }
 return new Response(null,{status:400});
}
