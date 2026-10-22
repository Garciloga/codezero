import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {apiEnabled,newApiKey,validScopes} from '../../../../lib/expansion/api-contract.mjs';
import {apiKeyOncePage} from '../../../../lib/localization/api-key-once';

const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
/** 5.4: create (shown once, never stored in clear) and revoke organization API keys; owner/admin only. */
export async function POST(req:Request){
 if(!workspaceEnabled()||!apiEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('api-keys:'+session.user.id,20,3600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,4000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),action=String(form.get('action')??'');if(!isUuid(org))return new Response(null,{status:400});
 const admin=createAdminSupabase(),page=new URL(`/teams/${org}/api`,req.url);
 const back=(p:Record<string,string>)=>{for(const [k,v] of Object.entries(p))page.searchParams.set(k,v);return Response.redirect(page,303);};
 if(action==='revoke'){const key=String(form.get('key_id')??'');if(!isUuid(key))return new Response(null,{status:400});
  const {error}=await admin.rpc('revoke_api_key',{p_org:org,p_actor:session.user.id,p_key:key});return back(error?{error:'SAVE_FAILED'}:{done:'revoke'});}
 if(action!=='create')return new Response(null,{status:400});
 const name=String(form.get('name')??'').trim(),scopes=validScopes(form.getAll('scope').map(String)),days=Number(form.get('days'));
 if(name.length<3||name.length>80||!scopes||!Number.isInteger(days)||days<1||days>365)return back({error:'INVALID_KEY'});
 const k=newApiKey();
 const {error}=await admin.rpc('create_api_key',{p_org:org,p_actor:session.user.id,p_name:name,p_prefix:k.prefix,p_hash:k.hash,p_scopes:scopes,p_days:days});
 if(error)return back({error:error.message?.includes('TOO_MANY_KEYS')?'TOO_MANY_KEYS':error.message?.includes('FORBIDDEN')?'FORBIDDEN':'SAVE_FAILED'});
 // Shown once in a non-cached response; it is never put in a URL, a log or the database.
 const html=apiKeyOncePage(esc(k.key),esc(page.pathname));
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer'}});
}
