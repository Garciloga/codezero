import {randomBytes} from 'node:crypto';
import {resolveTxt} from 'node:dns/promises';
import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {talentError} from '../../../../lib/talent-core';
import {tokenHash} from '../../../../lib/passport-connect';
import {WEBHOOK_EVENTS,integrationsEnabled,publicHttpsUrl,seal,validDomain} from '../../../../lib/integrations-core';
import {runIntegrations,syncCalendars} from '../../../../lib/integrations-server';

/** RV-3 Connect avanzado: SCIM, webhooks, BambooHR/HubSpot, SSO (owner/admin) y calendario personal. Reglas repetidas en SQL. */
export async function POST(req:Request){
 if(!workspaceEnabled()||!integrationsEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('integrations:'+session.user.id,40,600);if(!rate.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,20000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),action=String(form.get('action')??'');if(!isUuid(org))return new Response(null,{status:400});
 const admin=createAdminSupabase(),actor=session.user.id,page=action.startsWith('calendar.')?'schedule':'integrations';
 const back=(p:Record<string,string>)=>{const u=new URL(`/teams/${org}/${page}`,req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 const rpc=async(fn:string,args:Record<string,unknown>,extra:Record<string,string>={})=>{const {error}=await admin.rpc(fn,{p_org:org,p_actor:actor,...args});return error?back({error:talentError(error)}):back({done:action,...extra});};
 const id=(k:string)=>{const v=String(form.get(k)??'');return isUuid(v)?v:null;};
 const isAdmin=async()=>{const m=await admin.from('organization_memberships').select('role').eq('organization_id',org).eq('user_id',actor).eq('active',true).maybeSingle();return !!m.data&&['owner','admin'].includes(m.data.role);};

 switch(action){
  case 'scim.create':{
   const prefix='scim_'+randomBytes(3).toString('hex'),token=prefix+'_'+randomBytes(32).toString('hex');
   return rpc('create_scim_token',{p_hash:tokenHash(token),p_prefix:prefix},{secret:token});
  }
  case 'scim.revoke':{const t=id('token_id');if(!t)return new Response(null,{status:400});return rpc('revoke_scim_token',{p_token:t});}
  case 'webhook.create':{
   const label=String(form.get('label')??'').trim(),url=String(form.get('url')??'').trim(),events=[...new Set(form.getAll('event').map(String))];
   if(label.length<2||label.length>80||!publicHttpsUrl(url)||!events.length||events.some(e=>!(e in WEBHOOK_EVENTS)))return back({error:'INVALID_INPUT'});
   const secret='whsec_'+randomBytes(24).toString('hex');
   return rpc('define_org_webhook',{p_label:label,p_url:url,p_secret_enc:seal(secret),p_events:events},{secret});
  }
  case 'webhook.revoke':{const w=id('webhook_id');if(!w)return new Response(null,{status:400});return rpc('revoke_org_webhook',{p_webhook:w});}
  case 'native.bamboohr':{
   const sub=String(form.get('subdomain')??'').trim().toLowerCase(),key=String(form.get('api_key')??'').trim();
   if(!/^[a-z0-9-]{2,60}$/.test(sub)||key.length<20||key.length>200)return back({error:'INVALID_INPUT'});
   return rpc('define_native_integration',{p_provider:'bamboohr',p_config:{subdomain:sub,deprovision:form.get('deprovision')==='1'},p_secret_enc:seal(key)});
  }
  case 'native.hubspot':{
   const key=String(form.get('token')??'').trim();if(!/^pat-[a-z0-9]+-[a-f0-9-]{20,}$/i.test(key)||key.length>200)return back({error:'INVALID_INPUT'});
   return rpc('define_native_integration',{p_provider:'hubspot',p_config:{},p_secret_enc:seal(key)});
  }
  case 'native.revoke':{const x=id('integration_id');if(!x)return new Response(null,{status:400});return rpc('revoke_native_integration',{p_integration:x});}
  case 'native.run':{
   const x=id('integration_id');if(!x||!await isAdmin())return new Response(null,{status:403});
   const own=await admin.from('native_integrations').select('id').eq('id',x).eq('organization_id',org).is('revoked_at',null).maybeSingle();if(!own.data)return back({error:'NOT_FOUND'});
   const limit=await consumeRateLimit('integration-run:'+x,3,3600);if(!limit.allowed)return back({error:'LIMIT_REACHED'});
   await runIntegrations(admin,x);return back({done:action});
  }
  case 'sso.add':{
   const domain=String(form.get('domain')??'').trim().toLowerCase();if(!validDomain(domain))return back({error:'INVALID_INPUT'});
   return rpc('add_sso_domain',{p_domain:domain,p_token:'garciloga-verify='+randomBytes(16).toString('hex')});
  }
  case 'sso.verify':{
   const d=id('domain_id');if(!d||!await isAdmin())return new Response(null,{status:403});
   const row=await admin.from('organization_sso_domains').select('domain,verification_token').eq('id',d).eq('organization_id',org).maybeSingle();if(!row.data)return back({error:'NOT_FOUND'});
   const records=(await resolveTxt(row.data.domain).catch(()=>[] as string[][])).map(r=>r.join(''));
   if(!records.includes(row.data.verification_token))return back({error:'DNS_PENDING'});
   return rpc('mark_sso_domain_verified',{p_domain:d});
  }
  case 'sso.remove':{const d=id('domain_id');if(!d)return new Response(null,{status:400});return rpc('remove_sso_domain',{p_domain:d});}
  case 'calendar.import':{
   const raw=String(form.get('ics_url')??'').trim().replace(/^webcal:/i,'https:');if(!publicHttpsUrl(raw))return back({error:'INVALID_INPUT'});
   const {error}=await admin.rpc('set_calendar_import',{p_org:org,p_user:actor,p_url_enc:seal(raw)});if(error)return back({error:talentError(error)});
   await syncCalendars(admin,{org,user:actor});return back({done:action});
  }
  case 'calendar.import_remove':{const {error}=await admin.rpc('set_calendar_import',{p_org:org,p_user:actor,p_url_enc:null});return error?back({error:talentError(error)}):back({done:action});}
 }
 return new Response(null,{status:400});
}
