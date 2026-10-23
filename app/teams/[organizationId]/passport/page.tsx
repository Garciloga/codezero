import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {awardStatus,type Award} from '../../../../lib/internal-credentials';
import {TALENT_ERRORS,talentCoreEnabled} from '../../../../lib/talent-core';
import {validToken} from '../../../../lib/passport-connect';
export const dynamic='force-dynamic';
const DONE:Record<string,string>={'passport.create':'Pasaporte creado.','passport.revoke':'Enlace revocado. Ya no se puede consultar.'};

/** RV-3 · EXP-ENT-09 Skill Passport: la persona titular elige qué compartir, con caducidad y revocación. */
export default async function SkillPassport({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!workspaceEnabled()||!talentCoreEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams,uid=session.user.id;
 const me=await session.supabase.from('organization_memberships').select('role').eq('organization_id',org).eq('user_id',uid).eq('active',true).maybeSingle();
 if(me.error||!me.data)notFound();
 const [awards,creds,parts,passports]=await Promise.all([
  session.supabase.from('organization_credential_awards').select('id,credential_id,user_id,awarded_at,expires_at,superseded_at,revoked_at').eq('organization_id',org).eq('user_id',uid).limit(500),
  session.supabase.from('organization_credentials').select('id,name').eq('organization_id',org),
  session.supabase.from('internal_project_participants').select('project_id,status,evaluation').eq('organization_id',org).eq('user_id',uid).eq('status','completed').eq('evaluation','meets'),
  session.supabase.from('skill_passports').select('id,title,award_ids,project_ids,expires_at,revoked_at,view_count,last_viewed_at,created_at').eq('organization_id',org).eq('user_id',uid).order('created_at',{ascending:false}).limit(50),
 ]);
 if(awards.error||creds.error||parts.error||passports.error)throw Error('PASSPORT_UNAVAILABLE');
 const projectIds=(parts.data??[]).map(p=>p.project_id);
 const projects=projectIds.length?await session.supabase.from('internal_projects').select('id,title').in('id',projectIds):{data:[],error:null};
 if(projects.error)throw Error('PASSPORT_UNAVAILABLE');
 const credName=new Map((creds.data??[]).map(c=>[c.id,c.name]));
 const current=((awards.data??[]) as Award[]).filter(a=>{const s=awardStatus(a);return s==='active'||s==='expiring';});
 const link=validToken(q.link)?new URL('/passport/'+q.link,process.env.NEXT_PUBLIC_APP_URL??'https://codezero-nine.vercel.app').toString():null;
 const now=Date.now();
 return <LocalizedContent><main className="wrap"><span className="pill">Skill Passport</span><h1>Mi pasaporte de habilidades</h1>
  <p>Crea un enlace verificable con las credenciales internas vigentes y los proyectos internos evaluados que tú elijas. Quien lo abra ve su estado actual: si una credencial se revoca o vence, el enlace lo refleja. No incluye notas de evidencia, evaluaciones textuales ni datos de otras personas.</p>
  {q.error&&<p role="alert">{TALENT_ERRORS[q.error]??TALENT_ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">{DONE[q.done]??'Listo.'}</p>}
  {link&&<section className="card" role="status"><h2>Tu enlace</h2><p>Cópialo ahora: por seguridad solo guardamos una huella y no podremos mostrarlo otra vez.</p><p><code style={{wordBreak:'break-all'}}>{link}</code></p><p><a className="btn secondary" href={link} target="_blank" rel="noreferrer">Abrir y ver el código QR</a></p></section>}
  <form className="card" method="post" action="/api/teams/talent"><h2>Nuevo enlace</h2><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="passport.create"/>
   {current.length+(projects.data??[]).length===0?<p>Aún no tienes credenciales vigentes ni proyectos evaluados para compartir.</p>:<>
   <label>Título<input name="title" required minLength={3} maxLength={120} defaultValue="Mis habilidades verificadas"/></label>
   {current.length>0&&<fieldset><legend>Credenciales vigentes</legend>{current.map(a=><label key={a.id} style={{display:'flex',gap:8,minHeight:44,alignItems:'center'}}><input type="checkbox" name="award_id" value={a.id} defaultChecked/>{credName.get(a.credential_id)??'Credencial'} · vence {a.expires_at.slice(0,10)}</label>)}</fieldset>}
   {(projects.data??[]).length>0&&<fieldset><legend>Proyectos internos evaluados</legend>{(projects.data??[]).map(p=><label key={p.id} style={{display:'flex',gap:8,minHeight:44,alignItems:'center'}}><input type="checkbox" name="project_id" value={p.id} defaultChecked/>{p.title}</label>)}</fieldset>}
   <label>Vigencia del enlace<select name="days" defaultValue="30"><option value="7">7 días</option><option value="30">30 días</option><option value="90">90 días</option><option value="180">180 días</option><option value="365">1 año</option></select></label>
   <button className="btn">Crear enlace</button></>}</form>
  <section className="card"><h2>Mis enlaces</h2>{(passports.data??[]).length?<ul>{(passports.data??[]).map(p=>{const live=!p.revoked_at&&Date.parse(p.expires_at)>now;return <li key={p.id}><strong>{p.title}</strong> · {p.award_ids.length} credenciales · {p.project_ids.length} proyectos · {p.revoked_at?'Revocado':live?`Activo hasta ${p.expires_at.slice(0,10)}`:'Vencido'} · {p.view_count} consultas
   {live&&<form method="post" action="/api/teams/talent" style={{display:'inline'}}><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="passport.revoke"/><input type="hidden" name="passport_id" value={p.id}/> <button className="btn secondary">Revocar</button></form>}</li>;})}</ul>:<p>No has creado enlaces.</p>}</section>
  <p><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></p>
 </main></LocalizedContent>;
}
