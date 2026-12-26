import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {ROLE_WORKFLOWS} from '../../../../lib/career-role-workflows';
import {competencyProfile,type CompetencyEvidence,type JobProfile} from '../../../../lib/competency-matrix';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";
import {READINESS,bench,candidateState,type Candidate,type Readiness} from '../../../../lib/succession';
import { Button, Select, TextArea, TextField } from "../../../ui";
export const dynamic='force-dynamic';
const ERRORS:Record<string,string>={INVALID_ROLE:'Revisa el puesto: nombre (3+), por qué es crítico (10+) y un puesto de referencia válido.',INVALID_NOMINATION:'Elige la preparación estimada y explica el motivo (10 a 2000 caracteres).',
 SELF_NOMINATION:'Nadie puede nominarse a sí mismo.',HOLDER:'Quien ocupa el puesto no puede ser candidato.',INVALID_TARGET:'Solo se nomina a personas empleadas activas.',INVALID_HOLDER:'Quien ocupa el puesto debe ser una persona empleada activa.',INVALID_PLAN:'Ese plan de formación no es de esta empresa.',
 NOT_NOMINATED:'No tienes nominación para ese puesto.',NOT_FOUND:'No encontramos el puesto.',FORBIDDEN:'Solo owner o admin gestionan la sucesión.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};
const STATE={accepted:'Aceptó',pending:'Pendiente de su respuesta',declined:'Rechazó'} as const;

/** B3.7 · Sucesión: puestos críticos y candidatos con consentimiento; sin decisiones automáticas. */
export default async function Succession({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!workspaceEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams,me=session.user.id,admin=createAdminSupabase();
 const own=await admin.from('organization_memberships').select('role,member_kind,active').eq('organization_id',org).eq('user_id',me).maybeSingle();
 if(own.error||!own.data?.active||own.data.member_kind!=='employee')notFound();
 const manage=['owner','admin'].includes(own.data.role);
 const [roles,cands]=await Promise.all([
  admin.from('succession_roles').select('id,name,position_key,why_critical,holder_id,archived_at').eq('organization_id',org).is('archived_at',null).order('name'),
  manage?admin.from('succession_candidates').select('role_id,user_id,readiness,readiness_note,accepted_at,declined_at,training_plan_id').eq('organization_id',org)
   :admin.from('succession_candidates').select('role_id,user_id,readiness,readiness_note,accepted_at,declined_at,training_plan_id').eq('organization_id',org).eq('user_id',me),
 ]);
 if(roles.error||cands.error)throw Error('SUCCESSION_UNAVAILABLE');
 const roleName=new Map((roles.data??[]).map(r=>[r.id,r.name]));
 const mineOnly=(cands.data??[]).filter(c=>c.user_id===me&&roleName.has(c.role_id));
 let members:{user_id:string;display_name:string;learning_position_key:string|null}[]=[],plans:{id:string;name:string}[]=[];
 let gaps=new Map<string,string[]>();
 if(manage){
  const [m,p]=await Promise.all([
   admin.from('organization_memberships').select('user_id,display_name,learning_position_key').eq('organization_id',org).eq('active',true).eq('member_kind','employee').order('display_name'),
   admin.from('training_plans').select('id,name').eq('organization_id',org).neq('state','closed').order('name'),
  ]);
  if(m.error||p.error)throw Error('SUCCESSION_UNAVAILABLE');members=m.data??[];plans=p.data??[];
  // Informational gap: human-validated competency level vs. the reference role profile.
  const ids=[...new Set((cands.data??[]).map(c=>c.user_id))];
  if(ids.length){
   const [h,jp]=await Promise.all([admin.from('learning_evidence_history').select('*').eq('organization_id',org).in('user_id',ids).limit(5000),admin.from('learning_job_profiles').select('*').order('version',{ascending:false})]);
   if(!h.error&&!jp.error)for(const c of cands.data??[]){
    const role=(roles.data??[]).find(r=>r.id===c.role_id);if(!role?.position_key)continue;
    const profile=((jp.data??[]) as JobProfile[]).find(x=>x.position_key===role.position_key)??null;if(!profile)continue;
    const g=competencyProfile(((h.data??[]) as CompetencyEvidence[]).filter(e=>e.user_id===c.user_id),profile).gaps.map(x=>x.name);
    gaps.set(c.role_id+'|'+c.user_id,g);
   }
  }
 }
 const name=(id:string|null)=>id?members.find(m=>m.user_id===id)?.display_name??'Persona':'—';
 const hidden=(n:string,v:string)=><input type="hidden" name={n} value={v}/>;
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance team-succession"><header className="gx-heading"><p className="gx-eyebrow">Desarrollo</p><h1>Sucesión de puestos clave</h1>
  <p>Planes de desarrollo para puestos críticos. La preparación la estima una persona, la persona candidata decide si acepta y el sistema no toma decisiones de contratación, ascenso ni sueldo. La brecha de competencias es solo una referencia formativa.</p></header>
  <nav className="team-governance-nav" aria-label="Secciones de sucesión">{mineOnly.length>0&&<a href="#mis-nominaciones">Mis nominaciones</a>}{manage&&(roles.data??[]).length>0&&<a href={'#puesto-'+(roles.data??[])[0].id}>Puestos clave</a>}{manage&&<a href="#nuevo-puesto">Nuevo puesto</a>}</nav>
  {q.error&&<p role="alert">{ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">Cambio guardado.</p>}
  {mineOnly.length>0&&<section id="mis-nominaciones" className="card"><h2>Mis nominaciones</h2>{mineOnly.map(c=><article key={c.role_id} style={{marginBottom:16}}><h3>{roleName.get(c.role_id)}</h3>
   <p>Preparación estimada: {READINESS[c.readiness as Readiness]} · {STATE[candidateState(c as Candidate)]}</p><p className="muted">{c.readiness_note}</p>
   {c.training_plan_id&&<p><Link prefetch={false} href={`/teams/${org}/plans/${c.training_plan_id}`}>Ver plan de formación</Link></p>}
   <form method="post" action="/api/teams/succession">{hidden('organization_id',org)}{hidden('role_id',c.role_id)}{!c.accepted_at&&<Button type="submit" name="action" value="accept">Aceptar participar</Button>} {!c.declined_at&&<Button variant="secondary" type="submit" name="action" value="decline">{c.accepted_at?'Dejar de participar':'No me interesa'}</Button>}</form></article>)}</section>}
  {manage&&<>{(roles.data??[]).map(r=>{const list=(cands.data??[]).filter(c=>c.role_id===r.id) as (Candidate&{readiness_note:string;role_id:string})[],b=bench(list);return <section id={'puesto-'+r.id} className="card team-governance-role" key={r.id}>
   <h2>{r.name}</h2><p>{r.why_critical}</p><p className="muted">Ocupa el puesto: <span translate="no">{name(r.holder_id)}</span>{r.position_key?` · referencia: ${ROLE_WORKFLOWS[r.position_key as keyof typeof ROLE_WORKFLOWS]?.title??r.position_key}`:''}</p>
   <p>Banca (solo quienes aceptaron): listas ahora {b.ready_now} · en 1 a 2 años {b.one_two_years} · en desarrollo {b.developing} · pendientes {b.pending}</p>
   {list.length?<ul>{list.map(c=>{const g=gaps.get(r.id+'|'+c.user_id);return <li key={c.user_id} style={{marginBottom:10}}><span translate="no">{name(c.user_id)}</span> · {READINESS[c.readiness]} · {STATE[candidateState(c)]}<p className="muted">{c.readiness_note}{g?(g.length?` · Brecha de referencia: ${g.join(', ')}`:' · Sin brecha frente al perfil de referencia'):''}</p>
    <form method="post" action="/api/teams/succession">{hidden('organization_id',org)}{hidden('role_id',r.id)}{hidden('user_id',c.user_id)}<Button variant="secondary" type="submit" name="action" value="remove">Retirar nominación</Button></form></li>;})}</ul>:<p className="gds-empty-inline">Sin candidatos todavía.</p>}
   <details><summary>Nominar o actualizar</summary><form method="post" action="/api/teams/succession">{hidden('organization_id',org)}{hidden('role_id',r.id)}{hidden('action','nominate')}
    <Select label="Persona" name="user_id" mark="required" options={[...members.filter(m=>m.user_id!==me&&m.user_id!==r.holder_id).map((m) => ({ id: String(m.user_id), label: String(m.display_name) }))]} />
    <Select label="Preparación estimada" name="readiness" options={[...Object.entries(READINESS).map(([k,v]) => ({ id: String(k), label: String(v) }))]} />
    <TextArea label="Por qué (lo verá la persona)" name="readiness_note" maxLength={2000} minLength={10} isRequired rows={2} />
    <Select label="Plan de formación (opcional)" name="training_plan_id" options={[{ id: "", label: "Sin plan" }, ...plans.map((p) => ({ id: String(p.id), label: String(p.name) }))]} />
    <p className="muted">La persona recibirá un aviso y deberá aceptar. Hasta entonces no cuenta en la banca.</p><Button type="submit">Guardar nominación</Button></form></details>
   <form method="post" action="/api/teams/succession">{hidden('organization_id',org)}{hidden('role_id',r.id)}<Button variant="secondary" type="submit" name="action" value="archive">Archivar puesto</Button></form>
  </section>;})}
  <form id="nuevo-puesto" className="card" method="post" action="/api/teams/succession"><h2>Nuevo puesto clave</h2>{hidden('organization_id',org)}{hidden('action','role')}
   <TextField label="Nombre" name="name" maxLength={120} minLength={3} isRequired /><TextArea label="Por qué es crítico" name="why_critical" maxLength={1500} minLength={10} isRequired rows={2} />
   <Select label="Puesto de referencia (para la brecha de competencias)" name="position_key" options={[{ id: "", label: "Sin referencia" }, ...Object.entries(ROLE_WORKFLOWS).map(([k,v]) => ({ id: String(k), label: String(v.title) }))]} />
   <Select label="Quién lo ocupa hoy (opcional)" name="holder_id" options={[{ id: "", label: "Nadie o vacante" }, ...members.map((m) => ({ id: String(m.user_id), label: String(m.display_name) }))]} />
   <Button type="submit">Crear puesto</Button></form></>}
  {!manage&&!mineOnly.length&&<p>No tienes nominaciones. Owner y admin de tu empresa gestionan los planes de sucesión.</p>}
  <div className="gds-app-actions"><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></div>
 </main></LocalizedContent>;
}
