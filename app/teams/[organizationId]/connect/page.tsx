import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {TALENT_ERRORS,talentCoreEnabled} from '../../../../lib/talent-core';
import {CONNECT_EVENTS,PROVIDERS} from '../../../../lib/passport-connect';
import {integrationsEnabled} from '../../../../lib/integrations-core';
export const dynamic='force-dynamic';
const DONE:Record<string,string>={'connect.define':'Conector autorizado.','connect.revoke':'Conector revocado. No se enviará nada más.'};
const DELIVERY:Record<string,string>={sent:'Enviado',failed:'Falló',skipped:'Omitido'};

/** RV-3 · EXP-ENT-08 Garciloga Connect (básico): avisos a Slack/Teams con consentimiento de owner/admin, alcance mínimo y bitácora. */
export default async function Connect({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!workspaceEnabled()||!talentCoreEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams;
 const me=await session.supabase.from('organization_memberships').select('role').eq('organization_id',org).eq('user_id',session.user.id).eq('active',true).maybeSingle();
 if(me.error||!me.data||!['owner','admin'].includes(me.data.role))notFound();
 const [conns,log]=await Promise.all([
  session.supabase.from('organization_connectors').select('id,provider,label,events,consent_at,revoked_at').eq('organization_id',org).order('created_at',{ascending:false}),
  session.supabase.from('connector_deliveries').select('id,connector_id,event,status,http_status,detail,created_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(50),
 ]);
 if(conns.error||log.error)throw Error('CONNECT_UNAVAILABLE');
 const label=new Map((conns.data??[]).map(c=>[c.id,c.label]));
 return <LocalizedContent><main className="wrap"><span className="pill">Garciloga Connect</span><h1>Conectores de la organización</h1>
  <p>Publica avisos de la organización en un canal de Slack o Microsoft Teams mediante un webhook entrante que tú creas en esa herramienta. Los mensajes solo contienen títulos, fechas y un enlace; nunca nombres, evaluaciones ni datos personales. Garciloga no lee mensajes ni calendarios del canal. Puedes revocar en cualquier momento.</p>
  {q.error&&<p role="alert">{TALENT_ERRORS[q.error]??TALENT_ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">{DONE[q.done]??'Listo.'}</p>}
  <section className="card"><h2>Conectores</h2>{(conns.data??[]).length?<ul>{(conns.data??[]).map(c=><li key={c.id}><strong>{c.label}</strong> · {PROVIDERS[c.provider as keyof typeof PROVIDERS]} · {c.events.map((e:string)=>CONNECT_EVENTS[e as keyof typeof CONNECT_EVENTS]??e).join(', ')} · {c.revoked_at?`revocado ${c.revoked_at.slice(0,10)}`:`autorizado ${c.consent_at.slice(0,10)}`}
   {!c.revoked_at&&<form method="post" action="/api/teams/talent" style={{display:'inline'}}><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="connect.revoke"/><input type="hidden" name="connector_id" value={c.id}/> <button className="btn secondary">Revocar</button></form>}</li>)}</ul>:<p>No hay conectores.</p>}</section>
  <form className="card" method="post" action="/api/teams/talent"><h2>Nuevo conector</h2><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="connect.define"/>
   <label>Herramienta<select name="provider" required>{Object.entries(PROVIDERS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   <label>Nombre del canal<input name="label" required minLength={2} maxLength={80} placeholder="#formacion"/></label>
   <label>URL del webhook entrante<input type="url" name="webhook_url" required maxLength={600} placeholder="https://hooks.slack.com/services/…" autoComplete="off"/></label>
   <p className="muted">Slack: hooks.slack.com. Teams: flujo «Workflows» (logic.azure.com o powerplatform.com) o webhook de office.com. Otros dominios se rechazan. La URL no se vuelve a mostrar.</p>
   <fieldset><legend>Qué publicar</legend>{Object.entries(CONNECT_EVENTS).map(([k,v])=><label key={k} style={{display:'flex',gap:8,minHeight:44,alignItems:'center'}}><input type="checkbox" name="event" value={k}/>{v}</label>)}</fieldset>
   <label style={{display:'flex',gap:8,minHeight:44,alignItems:'center'}}><input type="checkbox" name="consent" value="1" required/>Autorizo, en nombre de la organización, enviar estos avisos a ese canal.</label>
   <button className="btn">Autorizar conector</button></form>
  <section className="card"><h2>Bitácora de entregas</h2>{(log.data??[]).length?<div style={{overflowX:'auto'}}><table><thead><tr><th scope="col">Fecha</th><th scope="col">Conector</th><th scope="col">Evento</th><th scope="col">Resultado</th></tr></thead><tbody>
   {(log.data??[]).map(d=><tr key={d.id}><td>{d.created_at.slice(0,16).replace('T',' ')}</td><td>{label.get(d.connector_id)??'—'}</td><td>{CONNECT_EVENTS[d.event as keyof typeof CONNECT_EVENTS]??d.event}</td><td>{DELIVERY[d.status]??d.status}{d.http_status?` · HTTP ${d.http_status}`:''}{d.detail?` · ${d.detail}`:''}</td></tr>)}</tbody></table></div>:<p>Sin entregas todavía.</p>}</section>
  <p className="muted">Sistemas de RR. HH.: la carga masiva de personas sigue disponible en <Link href={`/teams/${org}/import`}>Importar</Link>.{integrationsEnabled()&&<> SCIM, webhooks firmados, BambooHR, HubSpot y SSO en <Link href={`/teams/${org}/integrations`}>Integraciones</Link>.</>}</p>
  <p><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></p>
 </main></LocalizedContent>;
}
