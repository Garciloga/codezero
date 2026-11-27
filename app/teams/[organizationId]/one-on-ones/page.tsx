import Link from 'next/link';
import LocalizedContent from '../../../components/localization/server';
import {notFound,redirect} from 'next/navigation';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {meetingProviderLabel,type Meeting} from '../../../../lib/growth-suite/one-on-one-model';
import styles from '../../../suite-desarrollo/suite.module.css';
import { Button, DatePicker, Select, TextArea, TextField } from "../../../ui";
export const dynamic='force-dynamic';
export const metadata={title:'One-on-One · reuniones | Garciloga',robots:{index:false,follow:false}};
export default async function OneOnOnes({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{done?:string;error?:string}>}){
 if(!growthAdvancedEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const s=await workspaceUser();if(!s)redirect('/login');const me=s.user.id;
 const a=createAdminSupabase();
 const own=await s.supabase.from('organization_memberships').select('reports_to,role').eq('organization_id',org).eq('user_id',me).eq('active',true).maybeSingle();
 if(!own.data||own.error)notFound();
 const [direct,history]=await Promise.all([
  a.from('organization_memberships').select('user_id,display_name').eq('organization_id',org).eq('reports_to',me).eq('active',true).limit(100),
  s.supabase.from('suite_one_on_ones').select('id,organization_id,employee_id,manager_id,created_by,starts_at,status,agenda,agreements,meeting_url,revision,created_at,updated_at')
   .eq('organization_id',org).order('starts_at',{ascending:false}).limit(100)
 ]);
 if(history.error||direct.error)throw Error('ONE_ON_ONES_UNAVAILABLE');
 const candidates=[...(own.data.reports_to?[{user_id:own.data.reports_to,display_name:'Mi responsable'}]:[]),...(direct.data??[])];
 const unique=[...new Map(candidates.filter(x=>isUuid(x.user_id)).map(x=>[x.user_id,x])).values()];
 const names=new Map(unique.map(x=>[x.user_id,x.display_name]));
 const q=await searchParams;
 const field=(m:Meeting)=><><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="meeting_id" value={m.id}/><input type="hidden" name="revision" value={m.revision}/></>;
 return <LocalizedContent><main className={'wrap '+styles.page}>
 <header className={styles.hero}><span className={styles.eyebrow}>GARCILOGA · ONE-ON-ONE</span><header className="gx-heading"><h1>Reuniones de desarrollo con acuerdos</h1></header>
 <p>Un integrante propone la conversación, la otra persona confirma. Solo quien lidera redacta acuerdos; el empleado debe validarlos para cerrar el encuentro. Acceso limitado a las dos personas y a su organización activa.</p>
 <Link href="/suite-desarrollo">Desarrollo integral →</Link></header>
 {q.done&&<p role="status">Cambio registrado.</p>}{q.error&&<p role="alert">No se pudo guardar. Revisa las condiciones y permisos.</p>}
 <section className={styles.panel}><h2>Proponer una conversación</h2>
 {unique.length===0?<p className={styles.muted}>Necesitas un responsable asignado o personas que te reporten.</p>:
 <form className={styles.form} action="/api/teams/one-on-ones" method="post">
  <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="propose"/>
  <Select label="Persona" name="other_id" mark="required" options={[...unique.map((x) => ({ id: String(x.user_id), label: String(x.display_name) }))]} />
  <DatePicker label="Fecha y hora (UTC)" name="starts_at" mark="required" withTime />
  <TextArea label="Objetivos de la conversación" name="agenda" maxLength={2000} minLength={10} isRequired rows={3} />
  <TextField label="Enlace de videollamada (opcional)" name="meeting_url" maxLength={3000} placeholder="https://meet.google.com/... o enlace de Teams / Zoom" inputMode="url" />
  <p className={styles.muted}>Compatible con Google Meet, Microsoft Teams, Zoom, Webex, Jitsi y otros enlaces HTTPS públicos. No genera ni reserva videollamadas automáticamente.</p>
  <button className={styles.primary}>Enviar invitación para confirmar</button>
 </form>}</section>
 <section className={styles.panel}><h2>Mis conversaciones</h2>
 {(history.data??[]).length?<ul className={styles.focus}>{((history.data??[]) as Meeting[]).map(m=><li key={m.id}>
  <strong>Con {names.get(m.employee_id===me?m.manager_id:m.employee_id)??'colaborador/a'} · {m.status}</strong>
  <small>{m.starts_at.slice(0,16).replace('T',' ')} UTC · Revisión {m.revision}</small>
  <p>{m.agenda}</p>{m.agreements&&<p><strong>Acuerdos:</strong> {m.agreements}</p>}
  {m.meeting_url&&<p><a href={m.meeting_url} target="_blank" rel="noopener noreferrer nofollow">Entrar a {meetingProviderLabel(m.meeting_url)}</a></p>}
  {['proposed','accepted'].includes(m.status)&&<form method="post" action="/api/teams/one-on-ones" className={styles.form}>
   {field(m)}<TextField label="Enlace de la reunión (Google Meet, Teams, Zoom u otro HTTPS)" name="meeting_url" maxLength={3000} placeholder="https://..." defaultValue={m.meeting_url} /><button className={styles.primary} name="action" value="set_link">Guardar o actualizar enlace</button>
  </form>}
  {m.status==='proposed'&&m.created_by!==me&&<form method="post" action="/api/teams/one-on-ones">{field(m)}<button className={styles.primary} name="action" value="accept">Confirmar reunión</button></form>}
  {m.status==='accepted'&&m.manager_id===me&&<form method="post" action="/api/teams/one-on-ones" className={styles.form}>{field(m)}
   <TextArea label="Acuerdos y responsables" name="agreements" maxLength={4000} minLength={10} defaultValue={m.agreements} isRequired rows={3} />
   <button className={styles.primary} name="action" value="set_agreements">Proponer o actualizar acuerdos</button></form>}
  {m.status==='accepted'&&m.employee_id===me&&m.agreements.trim().length>=10&&<form method="post" action="/api/teams/one-on-ones">{field(m)}<button className={styles.primary} name="action" value="complete">Validar acuerdos y cerrar</button></form>}
  {['proposed','accepted'].includes(m.status)&&<form method="post" action="/api/teams/one-on-ones">{field(m)}<Button variant="secondary" type="submit" name="action" value="cancel">Cancelar</Button></form>}
 </li>)}</ul>:<p className={styles.muted}>No tienes reuniones registradas todavía.</p>}
 </section>
 <p className={styles.footnote}>Las reuniones no se sincronizan con un calendario externo. Los acuerdos son información privada compartida solo por sus participantes; la aprobación no constituye una evaluación laboral.</p>
 </main></LocalizedContent>;
}
