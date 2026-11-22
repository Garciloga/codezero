import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {COMPETENCIES} from '../../../../lib/competency-matrix';
import {ASSIGNABLE_COMPETENCIES,EMPHASIS_LABELS,STATUS_LABELS,courseAssignmentsEnabled} from '../../../../lib/course-assignments';
import {courseAssignmentContext} from '../../../../lib/course-assignments-server';
export const dynamic='force-dynamic';
const ERRORS:Record<string,string>={INVALID_ASSIGNMENT:'Revisa el curso, la competencia, la intensidad, la fecha y elige al menos una persona o un equipo.',INVALID_DUE:'La fecha debe estar entre hoy y un año.',FORBIDDEN_TARGET:'Incluiste a una persona que no puedes gestionar.',FORBIDDEN:'No tienes permiso para asignar cursos en esta organización.',COURSE_UNAVAILABLE:'El curso ya no está publicado.',UNKNOWN_TEAM:'El equipo no existe.',NO_TARGETS:'No hay personas para asignar.',INVALID_TARGETS:'Puedes asignar hasta 500 personas a la vez.',NOT_FOUND:'La asignación ya no existe.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};
const fmt=(iso:string)=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(new Date(iso));

/** Asignar cursos publicados completos por competencia, intensidad y equipo, con seguimiento de lectura. */
export default async function TeamCourses({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{error?:string;done?:string;n?:string;competencia?:string;intensidad?:string;persona?:string}>}){
 const {organizationId:org}=await params;if(!isUuid(org)||!courseAssignmentsEnabled())notFound();
 const c=await courseAssignmentContext(org);if(!c)redirect('/dashboard');
 const q=await searchParams,today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
 // Optional prefill from a performance gap; only whitelisted values and people this manager can already see.
 const preCompetency=(ASSIGNABLE_COMPETENCIES as readonly string[]).includes(q.competencia??'')?q.competencia!:'';
 const preEmphasis=q.intensidad&&q.intensidad in EMPHASIS_LABELS?q.intensidad:'focused';
 const prePerson=c.people.some(p=>p.user_id===q.persona)?q.persona!:'';
 return <LocalizedContent><main className="wrap team-courses"><header className="gx-heading"><p className="gx-eyebrow">{c.organization.name}</p><h1>Cursos asignados</h1></header>
  <p>Asigna cursos publicados completos a personas o equipos, con una competencia prioritaria, una intensidad y una fecha objetivo. El avance muestra lecciones leídas: no evalúa desempeño, no certifica y no decide ascensos.</p>
  {q.error&&<p role="alert">{ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}
  {q.done==='assign'&&<p role="status">Curso asignado a {q.n??'0'} personas.</p>}{preCompetency&&<p role="status">Sugerencia desde una brecha de desempeño: competencia y persona ya seleccionadas. Elige el curso y la fecha; la asignación no evalúa ni certifica.</p>}{q.done==='revoke'&&<p role="status">Asignación retirada. Se conserva el historial.</p>}
  {c.courses.length?<form className="card team-courses-form" method="post" action="/api/teams/course-assignments">
   <h2>Nueva asignación</h2><input type="hidden" name="action" value="assign"/><input type="hidden" name="organization_id" value={org}/>
   <label>Curso<select name="course_id" required defaultValue=""><option value="" disabled>Selecciona un curso</option>{c.courses.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
   <label>Competencia prioritaria<select name="competency" required defaultValue={preCompetency}><option value="" disabled>Elige competencia</option>{ASSIGNABLE_COMPETENCIES.map(k=><option key={k} value={k}>{COMPETENCIES[k]}</option>)}</select></label>
   <label>Intensidad<select name="emphasis" required defaultValue={preEmphasis}>{Object.entries(EMPHASIS_LABELS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   <label>Fecha objetivo<input type="date" name="due_date" required min={today}/></label>
   <label>Equipo completo (opcional)<select name="team_id" defaultValue=""><option value="">Sin equipo</option>{c.teams.map(t=><option key={t.id} value={t.id} translate="no">{t.name}</option>)}</select></label>
   <fieldset className="team-courses-people"><legend>Personas (opcional si eliges un equipo)</legend>
    {c.people.length?c.people.map(p=><label key={p.user_id}><input type="checkbox" name="target" value={p.user_id} defaultChecked={p.user_id===prePerson}/> <span translate="no">{p.name}</span></label>):<p className="gds-empty-inline">No hay personas que puedas gestionar.</p>}</fieldset>
   <p className="muted">Solo se asigna a personas activas que puedes gestionar; con un equipo se incluyen sus integrantes. Repetir una asignación no la duplica y conserva el plazo más cercano.</p>
   <button className="btn">Asignar curso</button>
  </form>:<section className="card"><p>Todavía no hay cursos publicados para asignar.</p></section>}
  <section className="card team-courses-list"><h2>Asignaciones activas · {c.assignments.length}</h2>
   {c.assignments.length?<div className="vivo-table-scroll" tabIndex={0} role="region" aria-label="Asignaciones de cursos"><table><thead><tr><th scope="col">Persona</th><th scope="col">Curso</th><th scope="col">Competencia</th><th scope="col">Intensidad</th><th scope="col">Fecha objetivo</th><th scope="col">Avance</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead><tbody>
    {c.assignments.map(a=><tr key={a.id} data-status={a.status}><th scope="row" translate="no">{a.name}</th><td>{a.course_title}</td><td>{COMPETENCIES[a.competency as keyof typeof COMPETENCIES]??a.competency}</td><td>{EMPHASIS_LABELS[a.emphasis as keyof typeof EMPHASIS_LABELS]??a.emphasis}</td><td>{fmt(a.due_at)}</td><td>{a.read} de {a.total} lecciones</td><td>{STATUS_LABELS[a.status]}</td>
     <td><form method="post" action="/api/teams/course-assignments"><input type="hidden" name="action" value="revoke"/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="assignment_id" value={a.id}/><button className="btn secondary">Retirar</button></form></td></tr>)}
   </tbody></table></div>:<p className="gds-empty-inline">No hay cursos asignados.</p>}</section>
  <p><Link className="btn secondary" href={`/teams/${org}/plans`}>Planes de formación</Link> <Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></p>
 </main></LocalizedContent>;
}
