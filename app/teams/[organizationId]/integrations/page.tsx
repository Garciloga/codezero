import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {TALENT_ERRORS} from '../../../../lib/talent-core';
import {WEBHOOK_EVENTS,integrationsEnabled,ssoEnabled} from '../../../../lib/integrations-core';
export const dynamic='force-dynamic';
const DONE:Record<string,string>={'scim.create':'Token SCIM creado.','scim.revoke':'Token SCIM revocado.','webhook.create':'Webhook autorizado.','webhook.revoke':'Webhook revocado.',
 'native.bamboohr':'BambooHR conectado. La sincronización corre cada 6 horas o con «Sincronizar ahora».','native.hubspot':'HubSpot conectado.','native.revoke':'Integración revocada y credencial borrada.','native.run':'Sincronización ejecutada.',
 'sso.add':'Dominio agregado. Publica el registro TXT y pulsa «Verificar».','sso.verify':'Dominio verificado.','sso.remove':'Dominio eliminado.'};
const STATUS:Record<string,string>={ok:'Correcta',partial:'Parcial',failed:'Falló'};
const fmt=(iso:string|null)=>iso?iso.slice(0,16).replace('T',' ')+' UTC':'—';

/** RV-3 Connect avanzado: aprovisionamiento SCIM, webhooks firmados, HRIS/CRM y SSO. Solo owner/admin. */
export default async function Integrations({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!workspaceEnabled()||!integrationsEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams,s=session.supabase;
 const me=await s.from('organization_memberships').select('role').eq('organization_id',org).eq('user_id',session.user.id).eq('active',true).maybeSingle();
 if(me.error||!me.data||!['owner','admin'].includes(me.data.role))notFound();
 const [tokens,ids,hooks,deliveries,natives,domains]=await Promise.all([
  s.from('scim_tokens').select('id,prefix,created_at,last_used_at,revoked_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(20),
  s.from('scim_identities').select('id,user_name,external_id,display_name,user_id,active,source,updated_at').eq('organization_id',org).order('updated_at',{ascending:false}).limit(100),
  s.from('organization_webhooks').select('id,label,url,events,created_at,revoked_at').eq('organization_id',org).order('created_at',{ascending:false}),
  s.from('webhook_deliveries').select('id,webhook_id,event,status,http_status,detail,created_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(30),
  s.from('native_integrations').select('id,provider,config,created_at,last_run_at,last_status,last_summary,revoked_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(20),
  s.from('organization_sso_domains').select('id,domain,verification_token,verified_at,enabled').eq('organization_id',org).order('domain'),
 ]);
 if([tokens,ids,hooks,deliveries,natives,domains].some(r=>r.error))throw Error('INTEGRATIONS_UNAVAILABLE');
 const base=new URL('/api/scim/v2',process.env.NEXT_PUBLIC_APP_URL??'https://codezero-nine.vercel.app').toString();
 const hookName=new Map((hooks.data??[]).map(h=>[h.id,h.label]));
 const active=(natives.data??[]).filter(n=>!n.revoked_at);
 const form=(action:string,extra:Record<string,string>={},children?:React.ReactNode,label='Confirmar',inline=true)=><form method="post" action="/api/teams/integrations" style={inline?{display:'inline'}:undefined}><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value={action}/>{Object.entries(extra).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}{children} <button className={inline?'btn secondary':'btn'}>{label}</button></form>;
 const secret=q.secret&&/^(scim_[a-z0-9]{6}_[a-f0-9]{64}|whsec_[a-f0-9]{48})$/.test(q.secret)?q.secret:null;
 return <LocalizedContent><main className="wrap"><span className="pill">Integraciones</span><h1>Integraciones empresariales</h1>
  <p>Conecta tu proveedor de identidad, tu sistema de RR. HH. y tu CRM. Cada conexión requiere autorización de owner o admin, usa el alcance mínimo, queda en la bitácora de auditoría y se puede revocar al instante. Las credenciales de terceros se guardan cifradas y no se vuelven a mostrar.</p>
  {q.error&&<p role="alert">{TALENT_ERRORS[q.error]??TALENT_ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">{DONE[q.done]??'Listo.'}</p>}
  {secret&&<section className="card" role="status"><h2>Copia este secreto ahora</h2><p>Por seguridad no se volverá a mostrar.</p><p><code style={{wordBreak:'break-all'}}>{secret}</code></p></section>}

  <section className="card"><h2>Aprovisionamiento SCIM 2.0</h2><p>Para Okta, Microsoft Entra ID, Google Workspace o JumpCloud. Altas crean una invitación (respetando los asientos del contrato); bajas desactivan a la persona con el mismo proceso que una baja manual. El token actúa en nombre de quien lo crea mientras siga siendo owner o admin.</p>
   <p>URL base: <code translate="no">{base}</code> · Autenticación: «Bearer token» · Recurso: Users</p>
   <ul>{(tokens.data??[]).map(t=><li key={t.id}><code translate="no">{t.prefix}_…</code> · creado {fmt(t.created_at)} · último uso {fmt(t.last_used_at)} {t.revoked_at?'· revocado':form('scim.revoke',{token_id:t.id},null,'Revocar')}</li>)}</ul>
   {form('scim.create',{},null,'Crear token SCIM',false)}
   {(ids.data??[]).length>0&&<details><summary>Personas aprovisionadas ({(ids.data??[]).length})</summary><ul>{(ids.data??[]).map(i=><li key={i.id} translate="no">{i.user_name}{i.display_name?` · ${i.display_name}`:''} · {i.source==='bamboohr'?'BambooHR':'SCIM'} · {i.active?(i.user_id?'miembro':'invitación pendiente'):'baja'}</li>)}</ul></details>}</section>

  <section className="card"><h2>Webhooks firmados</h2><p>Envía eventos a tu HRIS, CRM, Zapier o Make. Cada solicitud lleva la cabecera <code>Garciloga-Signature: t=…,v1=…</code> (HMAC-SHA256 de «t.cuerpo» con tu secreto). Solo direcciones HTTPS públicas; sin redirecciones.</p>
   <ul>{(hooks.data??[]).map(h=><li key={h.id}><strong>{h.label}</strong> · <span translate="no">{new URL(h.url).host}</span> · {h.events.map((e:string)=>WEBHOOK_EVENTS[e as keyof typeof WEBHOOK_EVENTS]??e).join(', ')} {h.revoked_at?'· revocado':form('webhook.revoke',{webhook_id:h.id},null,'Revocar')}</li>)}</ul>
   {form('webhook.create',{},<><label>Nombre<input name="label" required minLength={2} maxLength={80}/></label><label>URL HTTPS<input type="url" name="url" required maxLength={600} autoComplete="off"/></label>
    <fieldset><legend>Eventos</legend>{Object.entries(WEBHOOK_EVENTS).map(([k,v])=><label key={k} style={{display:'flex',gap:8,minHeight:44,alignItems:'center'}}><input type="checkbox" name="event" value={k}/>{v}</label>)}</fieldset></>,'Autorizar webhook',false)}
   {(deliveries.data??[]).length>0&&<details><summary>Últimas entregas</summary><ul>{(deliveries.data??[]).map(d=><li key={d.id}>{fmt(d.created_at)} · {hookName.get(d.webhook_id)??'—'} · {d.event} · {d.status}{d.http_status?` · HTTP ${d.http_status}`:''}{d.detail?` · ${d.detail}`:''}</li>)}</ul></details>}</section>

  <section className="card"><h2>Sistemas conectados</h2>
   {active.length>0&&<ul>{active.map(n=><li key={n.id}><strong>{n.provider==='bamboohr'?'BambooHR':'HubSpot'}</strong>{n.provider==='bamboohr'?` · ${String((n.config as {subdomain?:string}).subdomain??'')}`:''} · última sincronización {fmt(n.last_run_at)}{n.last_status?` · ${STATUS[n.last_status]}`:''}{n.last_summary?` · ${JSON.stringify(n.last_summary)}`:''} {form('native.run',{integration_id:n.id},null,'Sincronizar ahora')} {form('native.revoke',{integration_id:n.id},null,'Revocar')}</li>)}</ul>}
   <details><summary>BambooHR (RR. HH. → altas y bajas)</summary>{form('native.bamboohr',{},<><label>Subdominio de BambooHR<input name="subdomain" required pattern="[a-z0-9-]{2,60}" placeholder="miempresa"/></label><label>API key (solo lectura del directorio)<input type="password" name="api_key" required minLength={20} maxLength={200} autoComplete="off"/></label>
    <label style={{display:'flex',gap:8,minHeight:44,alignItems:'center'}}><input type="checkbox" name="deprovision" value="1"/>Dar de baja a quien ya no aparezca en el directorio de BambooHR</label></>,'Conectar BambooHR',false)}</details>
   <details><summary>HubSpot (CRM ← socios de Partner Academy)</summary><p className="muted">Sincroniza solo miembros partner (clientes y distribuidores) con sus credenciales vigentes en la propiedad «Credenciales Garciloga». Nunca envía empleados. Crea en HubSpot una «aplicación privada» con permisos crm.objects.contacts.write y crm.schemas.contacts.write.</p>
    {form('native.hubspot',{},<label>Token de la aplicación privada<input type="password" name="token" required maxLength={200} autoComplete="off" placeholder="pat-…"/></label>,'Conectar HubSpot',false)}</details></section>

  <section className="card"><h2>Inicio de sesión único (SSO)</h2>
   {!ssoEnabled()&&<p role="note">El SSO está preparado pero <strong>no activo</strong>: requiere SAML en el plan de Supabase de Garciloga. Puedes verificar tu dominio desde ahora.</p>}
   <ul>{(domains.data??[]).map(d=><li key={d.id}><strong translate="no">{d.domain}</strong> · {d.verified_at?(d.enabled?'SSO activo':'verificado; esperando configuración SAML de Garciloga'):<>pendiente: publica el TXT <code translate="no">{d.verification_token}</code> {form('sso.verify',{domain_id:d.id},null,'Verificar')}</>} {form('sso.remove',{domain_id:d.id},null,'Eliminar')}</li>)}</ul>
   {form('sso.add',{},<label>Dominio de correo de la empresa<input name="domain" required maxLength={200} placeholder="miempresa.com"/></label>,'Agregar dominio',false)}
   <p className="muted">Con SSO, la cuenta de la empresa autentica a la persona; la pertenencia a la organización sigue llegando por invitación o SCIM.</p></section>
  <p><Link className="btn secondary" href={`/teams/${org}/connect`}>Avisos en Slack y Teams</Link> <Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></p>
 </main></LocalizedContent>;
}
