import 'server-only';
import {lookup} from 'node:dns/promises';
import {createAdminSupabase} from './admin';
import {icsBusy,privateAddress,publicHttpsUrl,unseal,webhookSignature} from './integrations-core';
type Admin=ReturnType<typeof createAdminSupabase>;
type Result={ok:true;result?:Record<string,unknown>}|{ok:false;error:string;retryable:boolean};
const retryable=(s:number)=>s===408||s===429||s>=500;

/** HTTPS only, no redirects, every resolved address must be public, bounded body. Throws on violation. */
export async function safeFetch(raw:string,init:RequestInit&{maxBytes?:number}={},resolve=lookup){
 const u=publicHttpsUrl(raw);if(!u)throw Error('URL_NOT_ALLOWED');
 const addrs=await resolve(u.hostname,{all:true,verbatim:true}).catch(()=>[]);
 if(!addrs.length||addrs.some(a=>privateAddress(a.address)))throw Error('PRIVATE_ADDRESS');
 const res=await fetch(u,{...init,redirect:'manual',signal:AbortSignal.timeout(10000)});
 const max=init.maxBytes??1_000_000,reader=res.body?.getReader();let size=0;const chunks:Uint8Array[]=[];
 if(reader)for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error('RESPONSE_TOO_LARGE');}chunks.push(value);}
 return {status:res.status,text:Buffer.concat(chunks).toString('utf8')};
}

// ── Webhooks firmados ──
export async function deliverWebhook(admin:Admin,p:Record<string,unknown>):Promise<Result>{
 const id=String(p.webhook??''),eventId=String(p.event_id??''),event=String(p.event??'');
 const w=await admin.from('organization_webhooks').select('id,organization_id,url,secret_enc,revoked_at').eq('id',id).maybeSingle();
 if(w.error)return {ok:false,error:'WEBHOOK_UNAVAILABLE',retryable:true};
 const log=(status:string,http:number|null,detail:string|null)=>admin.rpc('record_webhook_delivery',{p_webhook:id,p_event_id:eventId,p_event:event,p_status:status,p_http:http,p_detail:detail});
 if(!w.data)return {ok:true,result:{skipped:'MISSING'}};
 if(w.data.revoked_at){await log('skipped',null,'REVOKED');return {ok:true,result:{skipped:true}};}
 const body=JSON.stringify({id:eventId,type:event,organization_id:w.data.organization_id,occurred_at:p.occurred_at,data:p.data});
 const t=Math.floor(Date.now()/1000);let status=0;
 try{status=(await safeFetch(w.data.url,{method:'POST',maxBytes:65536,headers:{'Content-Type':'application/json','User-Agent':'Garciloga-Webhooks/1','Garciloga-Event':event,'Garciloga-Delivery':eventId,'Garciloga-Signature':webhookSignature(unseal(w.data.secret_enc),t,body)},body})).status;}
 catch(e){const m=e instanceof Error?e.message:'SEND_FAILED';const final=['URL_NOT_ALLOWED','PRIVATE_ADDRESS','SECRET_UNREADABLE','INTEGRATIONS_KEY_MISSING'].includes(m);
  await log(final?'skipped':'failed',null,m.slice(0,60));return final?{ok:true,result:{skipped:m}}:{ok:false,error:'WEBHOOK_'+m.slice(0,40),retryable:true};}
 if(status>=200&&status<300){await log('sent',status,null);return {ok:true,result:{status}};}
 await log('failed',status,'HTTP_'+status);return {ok:false,error:'WEBHOOK_HTTP_'+status,retryable:retryable(status)};
}

// ── BambooHR (HRIS → altas/bajas por la misma lógica SCIM) ──
type Integration={id:string;organization_id:string;provider:string;config:Record<string,unknown>;secret_enc:string;created_by:string};
export async function runBambooHR(admin:Admin,x:Integration,fetcher=safeFetch){
 const sub=String(x.config.subdomain??'');if(!/^[a-z0-9-]{2,60}$/.test(sub))throw Error('INVALID_CONFIG');
 const res=await fetcher(`https://api.bamboohr.com/api/gateway.php/${sub}/v1/employees/directory`,{headers:{Accept:'application/json',Authorization:'Basic '+Buffer.from(unseal(x.secret_enc)+':x').toString('base64')},maxBytes:5_000_000});
 if(res.status!==200)throw Error('HTTP_'+res.status);
 const list=((JSON.parse(res.text) as {employees?:{id?:unknown;workEmail?:unknown;displayName?:unknown}[]}).employees??[]).slice(0,5000);
 let provisioned=0,failed=0;const seen=new Set<string>();
 for(const e of list){const email=String(e.workEmail??'').trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))continue;seen.add(email);
  const r=await admin.rpc('scim_upsert_identity',{p_org:x.organization_id,p_actor:x.created_by,p_user_name:email,p_external:String(e.id??''),p_display:String(e.displayName??''),p_active:true,p_source:'bamboohr'});
  r.error?failed++:provisioned++;}
 let deprovisioned=0;
 // Bajas solo si la organización lo eligió y el directorio llegó completo (nunca con una lista vacía).
 if(x.config.deprovision===true&&seen.size>0){
  const known=await admin.from('scim_identities').select('user_name').eq('organization_id',x.organization_id).eq('source','bamboohr').eq('active',true);
  for(const k of known.data??[])if(!seen.has(k.user_name)){const r=await admin.rpc('scim_upsert_identity',{p_org:x.organization_id,p_actor:x.created_by,p_user_name:k.user_name,p_external:null,p_display:null,p_active:false,p_source:'bamboohr'});if(!r.error)deprovisioned++;}
 }
 return {provisioned,failed,deprovisioned,directory:list.length};
}

// ── HubSpot (CRM ← socios de Partner Academy y sus credenciales vigentes) ──
export async function runHubSpot(admin:Admin,x:Integration,fetcher=safeFetch){
 const token=unseal(x.secret_enc),headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 const prop=await fetcher('https://api.hubapi.com/crm/v3/properties/contacts',{method:'POST',headers,body:JSON.stringify({name:'garciloga_credentials',label:'Credenciales Garciloga',type:'string',fieldType:'textarea',groupName:'contactinformation',description:'Credenciales internas vigentes en Garciloga Partner Academy'})});
 if(prop.status!==201&&prop.status!==409)throw Error('HTTP_'+prop.status);
 const rows=await admin.rpc('partner_crm_rows',{p_org:x.organization_id});if(rows.error)throw Error('ROWS_UNAVAILABLE');
 const list=(rows.data??[]) as {email:string;display_name:string;credentials:string}[];let synced=0,failed=0;
 for(let i=0;i<list.length;i+=100){
  const batch=list.slice(i,i+100).map(r=>{const [first,...rest]=r.display_name.split(' ');return {idProperty:'email',id:r.email,properties:{email:r.email,firstname:first,lastname:rest.join(' '),garciloga_credentials:r.credentials}};});
  const res=await fetcher('https://api.hubapi.com/crm/v3/objects/contacts/batch/upsert',{method:'POST',headers,body:JSON.stringify({inputs:batch})});
  if(res.status>=200&&res.status<300)synced+=batch.length;else failed+=batch.length;
 }
 return {synced,failed,partners:list.length};
}

export async function runIntegrations(admin:Admin,only?:string):Promise<Result>{
 let q=admin.from('native_integrations').select('id,organization_id,provider,config,secret_enc,created_by').is('revoked_at',null).limit(200);if(only)q=q.eq('id',only);
 const {data,error}=await q;if(error)return {ok:false,error:'INTEGRATIONS_UNAVAILABLE',retryable:true};
 let ok=0,bad=0;
 for(const x of (data??[]) as Integration[]){
  try{const summary=x.provider==='bamboohr'?await runBambooHR(admin,x):await runHubSpot(admin,x);
   await admin.rpc('record_integration_run',{p_integration:x.id,p_status:(summary as {failed:number}).failed?'partial':'ok',p_summary:summary});ok++;}
  catch(e){await admin.rpc('record_integration_run',{p_integration:x.id,p_status:'failed',p_summary:{error:(e instanceof Error?e.message:'FAILED').slice(0,80)}});bad++;}
 }
 return {ok:true,result:{ok,failed:bad}};
}

// ── Calendario personal: ocupado/libre ──
export async function syncCalendars(admin:Admin,only?:{org:string;user:string}):Promise<Result>{
 let q=admin.from('calendar_imports').select('organization_id,user_id,url_enc').order('last_sync_at',{ascending:true,nullsFirst:true}).limit(100);
 if(only)q=q.eq('organization_id',only.org).eq('user_id',only.user);
 const {data,error}=await q;if(error)return {ok:false,error:'CALENDARS_UNAVAILABLE',retryable:true};
 let ok=0,bad=0;
 for(const c of data??[]){
  let blocks:{s:string;e:string}[]|null=null;
  try{const url=unseal(c.url_enc).replace(/^webcal:/i,'https:');const res=await safeFetch(url,{headers:{Accept:'text/calendar'},maxBytes:3_000_000});if(res.status===200&&res.text.includes('BEGIN:VCALENDAR'))blocks=icsBusy(res.text,Date.now());}catch{}
  await admin.rpc('replace_calendar_busy',{p_org:c.organization_id,p_user:c.user_id,p_blocks:blocks??[],p_ok:blocks!==null});blocks?ok++:bad++;
 }
 return {ok:true,result:{ok,failed:bad}};
}
