import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {organizationView} from '../../../../lib/organization-server';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";
import {STATUS_LABELS,awardStatus,currentAwards,daysLeft,summarize,type Award} from '../../../../lib/internal-credentials';
import { Button, Select, TextArea, TextField } from "../../../ui";
export const dynamic='force-dynamic';
const MANAGERS=['owner','admin','manager','supervisor'];
const ERRORS:Record<string,string>={INVALID_CREDENTIAL:'Revisa la credencial: nombre (3+), descripción (10+), vigencia de 1 a 60 meses y hasta 10 actividades.',DUPLICATE_NAME:'Ya existe una credencial con ese nombre.',
 NOTE_REQUIRED:'Describe la evidencia que respalda el otorgamiento (10 caracteres o más).',SELF_AWARD:'Nadie puede otorgarse una credencial a sí mismo.',FORBIDDEN_TARGET:'No puedes gestionar a esa persona.',
 REASON_REQUIRED:'Explica el motivo de la revocación (10 caracteres o más).',NOT_CURRENT:'Ese otorgamiento ya no está vigente.',INVALID_ACTIVITIES:'Alguna actividad ya no está disponible.',FORBIDDEN:'No tienes permiso para esta acción.',NOT_FOUND:'No encontramos la credencial.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};
const DONE:Record<string,string>={define:'Credencial creada.',award:'Credencial otorgada. La persona recibió un aviso.',revoke:'Credencial revocada.'};

/** B3.5 · Credenciales internas: vigencia, aviso 30 días antes, renovación y revocación con motivo. */
export default async function Credentials({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!workspaceEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams;
 const me=await session.supabase.from('organization_memberships').select('role').eq('organization_id',org).eq('user_id',session.user.id).eq('active',true).maybeSingle();
 if(me.error||!me.data)notFound();
 const manager=MANAGERS.includes(me.data.role),owner=['owner','admin'].includes(me.data.role);
 const view=manager?await organizationView(org,MANAGERS):null;
 const [defs,awards,catalog]=await Promise.all([
  session.supabase.from('organization_credentials').select('id,name,description,validity_months,renewal_activity_ids,active').eq('organization_id',org).order('name'),
  session.supabase.from('organization_credential_awards').select('id,credential_id,user_id,awarded_at,expires_at,superseded_at,revoked_at,revoke_reason,evidence_note,awarded_by').eq('organization_id',org).order('awarded_at',{ascending:false}).limit(2000),
  owner?session.supabase.from('learning_activity_catalog').select('id,title').eq('active',true).order('id').limit(500):Promise.resolve({data:[],error:null}),
 ]);
 if(defs.error||awards.error||catalog.error)throw Error('CREDENTIALS_UNAVAILABLE');
 const names=new Map((view?.people??[]).map(p=>[p.user_id,p.display_name]));
 const name=(id:string)=>id===session.user.id?'Tú':names.get(id)??'Persona';
 const credName=new Map((defs.data??[]).map(d=>[d.id,d.name]));
 const all=(awards.data??[]) as (Award&{revoke_reason:string|null;evidence_note:string;awarded_by:string})[];
 const mine=all.filter(a=>a.user_id===session.user.id);
 const team=manager?currentAwards(all.filter(a=>a.user_id!==session.user.id)):[];
 const counts=summarize(all.filter(a=>a.user_id!==session.user.id));
 const people=(view?.people??[]).filter(p=>p.user_id!==session.user.id).sort((a,b)=>a.display_name.localeCompare(b.display_name));
 const row=(a:Award)=>{const s=awardStatus(a);return `${STATUS_LABELS[s]}${s==='active'||s==='expiring'?` · vence ${a.expires_at.slice(0,10)} (${daysLeft(a)} días)`:s==='expired'?` · venció ${a.expires_at.slice(0,10)}`:''}`;};
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance team-credentials"><header className="gx-heading"><p className="gx-eyebrow">Credenciales internas</p><h1>Credenciales de la empresa</h1>
  <p>Credenciales que define tu empresa, con vigencia y renovación. Las otorga una persona gestora distinta de quien la recibe, con evidencia escrita. No son certificados de Garciloga y no cambian puesto, sueldo, permisos ni acceso.</p></header>
  <nav className="team-governance-nav" aria-label="Secciones de credenciales"><a href="#mis-credenciales">Mis credenciales</a>{manager&&<a href="#equipo">Mi equipo</a>}{manager&&(defs.data??[]).some(d=>d.active)&&<a href="#otorgar">Otorgar</a>}{owner&&<a href="#nueva-credencial">Nueva credencial</a>}{manager&&(defs.data??[]).length>0&&<a href="#catalogo">Catálogo</a>}</nav>
  {q.error&&<p role="alert">{ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">{DONE[q.done]??'Listo.'}</p>}
  <section id="mis-credenciales" className="card"><h2>Mis credenciales</h2>{currentAwards(mine).length?<ul>{currentAwards(mine).map(({current,history})=><li key={current.id}><strong>{credName.get(current.credential_id)??'Credencial'}</strong> · {row(current)}{history>1?` · ${history-1} renovaciones`:''}</li>)}</ul>:<p className="gds-empty-inline">Aún no tienes credenciales internas.</p>}
   <p className="muted">Recibirás un aviso 30 días antes del vencimiento. Si la credencial tiene actividades de renovación, se te asignarán con esa fecha.</p></section>
  {manager&&<><section id="equipo" className="card"><h2>Mi equipo</h2><div className="gds-kpis"><div className="card gds-kpi"><span className="gds-kpi-label">Vigentes</span><strong className="gds-kpi-value">{counts.active}</strong></div><div className="card gds-kpi"><span className="gds-kpi-label">Por vencer</span><strong className="gds-kpi-value">{counts.expiring}</strong></div><div className="card gds-kpi"><span className="gds-kpi-label">Vencidas</span><strong className="gds-kpi-value">{counts.expired}</strong></div><div className="card gds-kpi"><span className="gds-kpi-label">Revocadas</span><strong className="gds-kpi-value">{counts.revoked}</strong></div></div>
   {team.length?<div style={{overflowX:'auto'}}><table><thead><tr><th scope="col">Persona</th><th scope="col">Credencial</th><th scope="col">Estado</th><th scope="col">Acción</th></tr></thead><tbody>
    {team.sort((a,b)=>a.current.expires_at.localeCompare(b.current.expires_at)).map(({current})=>{const s=awardStatus(current);return <tr key={current.id}><td translate="no">{name(current.user_id)}</td><td>{credName.get(current.credential_id)}</td><td>{row(current)}</td>
     <td>{(s==='active'||s==='expiring')?<details><summary>Revocar</summary><form method="post" action="/api/teams/credentials"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="revoke"/><input type="hidden" name="award_id" value={current.id}/>
      <TextField label="Motivo" name="reason" maxLength={500} minLength={10} isRequired /><Button variant="secondary" type="submit">Confirmar revocación</Button></form></details>:'—'}</td></tr>;})}
   </tbody></table></div>:<p>Nadie de tu equipo tiene credenciales todavía.</p>}</section>
  {(defs.data??[]).some(d=>d.active)&&<form id="otorgar" className="card" method="post" action="/api/teams/credentials"><h2>Otorgar o renovar</h2><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="award"/>
   <Select label="Credencial" name="credential_id" mark="required" options={[...(defs.data??[]).filter(d=>d.active).map((d) => ({ id: String(d.id), label: String(`${d.name} · ${d.validity_months} meses`) }))]} />
   <Select label="Persona" name="user_id" mark="required" options={[...people.map((p) => ({ id: String(p.user_id), label: String(p.display_name) }))]} />
   <TextArea label="Evidencia que respalda el otorgamiento" name="evidence_note" maxLength={2000} minLength={10} isRequired rows={3} />
   <p className="muted">Si la persona ya tiene esta credencial vigente, se renueva desde hoy y el historial se conserva.</p><Button type="submit">Otorgar</Button></form>}
  {owner&&<form id="nueva-credencial" className="card" method="post" action="/api/teams/credentials"><h2>Nueva credencial</h2><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="define"/>
   <TextField label="Nombre" name="name" maxLength={120} minLength={3} isRequired /><TextArea label="Qué acredita" name="description" maxLength={1500} minLength={10} isRequired rows={3} />
   <TextField label="Vigencia en meses" name="validity_months" defaultValue={String(12)} isRequired inputMode="numeric" />
   <details><summary>Actividades de renovación (opcional, hasta 10)</summary><div style={{maxHeight:260,overflowY:'auto'}}>{(catalog.data??[]).map(a=><label key={a.id} style={{display:'flex',gap:8,minHeight:44,alignItems:'center'}}><input type="checkbox" name="activity" value={a.id}/><span>{a.title}</span></label>)}</div></details>
   <Button type="submit">Crear credencial</Button></form>}
  {(defs.data??[]).length>0&&<section id="catalogo" className="card"><h2>Credenciales definidas</h2><ul>{(defs.data??[]).map(d=><li key={d.id}><strong>{d.name}</strong> · {d.validity_months} meses{d.renewal_activity_ids.length?` · ${d.renewal_activity_ids.length} actividades de renovación`:''}<p className="muted">{d.description}</p></li>)}</ul></section>}</>}
  <div className="gds-app-actions"><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></div>
 </main></LocalizedContent>;
}
