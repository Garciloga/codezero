import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {API_SCOPES,apiEnabled} from '../../../../lib/expansion/api-contract.mjs';
import {buttonClass} from '../../../ui/button';
import '../company-console.css';
export const dynamic='force-dynamic';
const ERRORS:Record<string,string>={INVALID_KEY:'Escribe un nombre (3 a 80 caracteres), elige al menos un alcance y una vigencia de 1 a 365 días.',TOO_MANY_KEYS:'Ya tienes 10 llaves vigentes. Revoca alguna antes de crear otra.',FORBIDDEN:'Solo owner o admin gestionan llaves.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};

/** 5.4 · Organization API keys (owner/admin). Read-only API, off unless GARCILOGA_PUBLIC_API=1. */
export default async function ApiKeys({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!workspaceEnabled()||!apiEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams,admin=createAdminSupabase();
 const me=await admin.from('organization_memberships').select('role,active').eq('organization_id',org).eq('user_id',session.user.id).maybeSingle();
 if(me.error||!me.data?.active||!['owner','admin'].includes(me.data.role))redirect(`/teams/${org}`);
 const [keys,usage]=await Promise.all([
  admin.from('organization_api_keys').select('id,name,prefix,scopes,created_at,last_used_at,expires_at,revoked_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(50),
  admin.from('organization_api_requests').select('endpoint,status,created_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(20),
 ]);
 if(keys.error||usage.error)throw Error('API_KEYS_UNAVAILABLE');
 const now=Date.now();
 return <LocalizedContent><main className="wrap team-development-page company-console"><header className="gx-heading"><p className="gx-eyebrow">Integraciones</p><h1>API de la empresa</h1></header>
  <p>Acceso de solo lectura para tus sistemas, con alcances, vencimiento y registro de cada uso. Las llaves se guardan solo como huella (hash), nunca en claro, y se muestran una sola vez.</p>
  {q.error&&<p role="alert">{ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">Llave revocada.</p>}
  <section className="card"><h2>Llaves</h2>{(keys.data??[]).length?<ul>{(keys.data??[]).map(k=>{const state=k.revoked_at?'Revocada':Date.parse(k.expires_at)<=now?'Vencida':'Vigente';return <li key={k.id} style={{marginBottom:10}}>
   <strong>{k.name}</strong> · <code translate="no">{k.prefix}…</code> · {state} · vence {k.expires_at.slice(0,10)} · último uso {k.last_used_at?k.last_used_at.slice(0,16).replace('T',' '):'nunca'}<br/><span className="muted">{(k.scopes as string[]).map((s:string)=>API_SCOPES[s as keyof typeof API_SCOPES]??s).join(' · ')}</span>
   {state==='Vigente'&&<form method="post" action="/api/teams/api-keys"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="revoke"/><input type="hidden" name="key_id" value={k.id}/><button className={buttonClass({variant:'secondary'})}>Revocar</button></form>}</li>;})}</ul>:<p className="gds-empty-inline">Aún no hay llaves.</p>}</section>
  <form className="card" method="post" action="/api/teams/api-keys"><h2>Nueva llave</h2><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="create"/>
   <label>Nombre<input name="name" required minLength={3} maxLength={80} placeholder="Sistema de RR. HH."/></label>
   <fieldset><legend>Alcances</legend>{Object.entries(API_SCOPES).map(([k,v])=><label key={k} style={{display:'flex',gap:8,minHeight:44,alignItems:'center'}}><input type="checkbox" name="scope" value={k} defaultChecked={k==='assignments.read'}/><span>{v} <code translate="no">{k}</code></span></label>)}</fieldset>
   <label>Vigencia en días<input type="number" name="days" min={1} max={365} defaultValue={90} required/></label><button className={buttonClass({})}>Crear llave</button></form>
  <section className="card"><h2>Uso reciente</h2>{(usage.data??[]).length?<ul>{(usage.data??[]).map((u,i)=><li key={i}><code translate="no">{u.endpoint}</code> · {u.status} · {u.created_at.slice(0,16).replace('T',' ')}</li>)}</ul>:<p className="gds-empty-inline">Sin solicitudes todavía.</p>}
   <p className="muted">Endpoint disponible: <code translate="no">GET /api/v1/assignments</code> con <code translate="no">Authorization: Bearer</code>, paginado con <code translate="no">cursor</code> y límite de 120 solicitudes por minuto por llave.</p></section>
  <p><Link className={buttonClass({variant:'secondary'})} href={`/teams/${org}`}>Volver al equipo</Link></p>
 </main></LocalizedContent>;
}
