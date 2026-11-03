import Link from 'next/link';
import {notFound} from 'next/navigation';
import {talentSession} from '../../../../lib/talent/crm/server';
import {ACCOUNT_STATUS_LABELS,ACCOUNT_TRANSITIONS,SERVICE_TIERS,SERVICE_TIER_LABELS,TIER_POLICIES,VACANCY_STATUS_LABELS,TalentError} from '../../../../lib/talent/crm/contract';
import {can,contractCapacity,isActiveVacancy} from '../../../../lib/talent/crm/domain';
import {ActionForm,Result,Timeline,mxn} from '../ui';

export const dynamic='force-dynamic';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Account workspace: diagnosis, services, vacancy creation from an operational problem, reports and timeline. */
export default async function TalentAccountPage({params,searchParams}:{params:Promise<{accountId:string}>;searchParams:Promise<{result?:string}>}){
 const session=await talentSession();if(!session)notFound();
 const {accountId}=await params,{result}=await searchParams;
 if(!UUID.test(accountId))notFound();
 const {crm,actor}=session;
 const bundle=await crm.accountBundle(accountId).catch(e=>{if(e instanceof TalentError&&['FORBIDDEN','NOT_FOUND'].includes(e.code))return null;throw e;});
 if(!bundle)notFound();
 const {account:a,diagnoses,contracts,vacancies,report,timeline}=bundle;
 const here='/admin/talent/'+a.id,hidden={account_id:a.id};
 const activeContracts=contracts.filter(c=>c.status==='active');
 return <main className="wrap talent">
  <p><Link prefetch={false} href="/admin/talent">← Talento</Link></p>
  <h1>{a.name} <span className="pill" data-testid="account-status">{ACCOUNT_STATUS_LABELS[a.status]}</span></h1>
  <Result code={result}/>
  <section className="card"><h2>Estado de la cuenta</h2>
   <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{ACCOUNT_TRANSITIONS[a.status].filter(to=>can(actor,to==='archived'?'account.archive':'account.update',a.id)).map(to=>
    <ActionForm key={to} action="account_status" hidden={{...hidden,status:to,version:a.version}} returnTo={here}><button className="btn secondary">Pasar a {ACCOUNT_STATUS_LABELS[to]}</button></ActionForm>)}</div>
   {a.notes&&<p className="muted">{a.notes}</p>}
   {can(actor,'account.update',a.id)&&<ActionForm action="assign_recruiter" hidden={hidden} returnTo={here} className="grid grid2" label="Asignar reclutador">
    <label>Asignar reclutador (ID de usuario)<input name="user_id" required pattern="[0-9a-fA-F-]{36}"/></label><button className="btn secondary">Asignar</button>
   </ActionForm>}
  </section>
  <section className="card"><h2>Diagnóstico empresarial</h2>
   {diagnoses.map(d=><article key={d.id} className="card"><strong>Urgencia {d.urgency}/5</strong><p>{d.problem}</p><p className="muted">Impacto: {d.impact}</p>{d.constraints&&<p className="muted">Restricciones: {d.constraints}</p>}</article>)}
   {a.status!=='archived'&&<ActionForm action="add_diagnosis" hidden={hidden} returnTo={here} className="grid grid2" label="Nuevo diagnóstico">
    <label>Problema operativo<textarea name="problem" required minLength={10} maxLength={2000}/></label>
    <label>Impacto en el negocio<textarea name="impact" required minLength={5} maxLength={1000}/></label>
    <label>Urgencia (1-5)<input name="urgency" type="number" min={1} max={5} defaultValue={3} required/></label>
    <label>Equipo actual<input name="current_team" maxLength={500}/></label>
    <label>Restricciones<input name="constraints" maxLength={1000}/></label>
    <button className="btn">Guardar diagnóstico</button>
   </ActionForm>}
  </section>
  <section className="card"><h2>Servicios contratados</h2>
   <table><thead><tr><th>Servicio</th><th>Exclusiva</th><th>Capacidad</th><th>Tarifa</th><th>Vigencia</th><th></th></tr></thead><tbody>
    {contracts.map(c=>{const used=vacancies.filter(v=>v.contract_id===c.id&&isActiveVacancy(v)).length;return <tr key={c.id}>
     <td>{SERVICE_TIER_LABELS[c.tier]} {c.status==='ended'&&<span className="pill">Terminado</span>}</td><td>{c.exclusive?'Sí':'No'}</td>
     <td data-testid={'capacity-'+c.tier}>{used}/{contractCapacity(c)}</td><td>{mxn(c.fee_cents)}</td><td>{c.starts_on} → {c.ends_on??'abierto'}</td>
     <td>{c.status==='active'&&can(actor,'contract.write',a.id)&&<ActionForm action="end_contract" hidden={{...hidden,contract_id:c.id,version:c.version}} returnTo={here}><button className="btn secondary">Terminar</button></ActionForm>}</td></tr>;})}
   </tbody></table>
   {can(actor,'contract.write',a.id)&&a.status!=='archived'&&<ActionForm action="create_contract" hidden={hidden} returnTo={here} className="grid grid3" label="Nuevo servicio">
    <label>Servicio<select name="tier">{SERVICE_TIERS.map(t=><option key={t} value={t}>{SERVICE_TIER_LABELS[t]} · {TIER_POLICIES[t].description}</option>)}</select></label>
    <label><input type="checkbox" name="exclusive"/> Búsqueda exclusiva</label>
    <label>Capacidad RPO (vacantes activas)<input name="max_active" type="number" min={1} max={50}/></label>
    <label>Tarifa MXN<input name="fee" inputMode="decimal"/></label>
    <label>Inicio<input name="starts_on" type="date" required defaultValue={new Date().toISOString().slice(0,10)}/></label>
    <label>Fin<input name="ends_on" type="date"/></label>
    <button className="btn">Contratar servicio</button>
   </ActionForm>}
  </section>
  <section className="card"><h2>Vacantes</h2>
   <ul>{vacancies.map(v=><li key={v.id}><Link prefetch={false} href={`${here}/vacantes/${v.id}`}>{v.title}</Link> · {VACANCY_STATUS_LABELS[v.status]}</li>)}</ul>
   {can(actor,'vacancy.write',a.id)&&!['archived','paused'].includes(a.status)&&<>
    <h3>Crear vacante desde un problema operativo</h3>
    <ActionForm action="create_vacancy" hidden={hidden} returnTo={here} className="grid grid2" label="Crear vacante">
     <label>Diagnóstico de origen<select name="diagnosis_id"><option value="">Ninguno</option>{diagnoses.map(d=><option key={d.id} value={d.id}>{d.problem.slice(0,70)}</option>)}</select></label>
     <label>Título del puesto<input name="title" required minLength={3} maxLength={120}/></label>
     <label>Problema operativo a resolver<textarea name="operational_problem" required minLength={10} maxLength={2000}/></label>
     <label>Seniority<input name="seniority" required defaultValue="Senior" maxLength={40}/></label>
     <label>Ubicación<input name="location" maxLength={120}/></label>
     <label>Modalidad<select name="work_mode"><option value="hybrid">Híbrido</option><option value="onsite">Presencial</option><option value="remote">Remoto</option></select></label>
     <label>Skills (una por línea: Nombre:nivel 1-5[:req])<textarea name="skills" required placeholder={'Excel:4:req\nLiderazgo:3'}/></label>
     <label>Responsabilidades (una por línea)<textarea name="responsibilities"/></label>
     <label>Resultados esperados (una por línea)<textarea name="outcomes"/></label>
     <label>Presupuesto mínimo MXN<input name="budget_min" inputMode="decimal"/></label>
     <label>Presupuesto máximo MXN<input name="budget_max" inputMode="decimal"/></label>
     <label>Servicio<select name="contract_id"><option value="">Sin asignar</option>{activeContracts.map(c=><option key={c.id} value={c.id}>{SERVICE_TIER_LABELS[c.tier]}</option>)}</select></label>
     <label><input type="checkbox" name="exclusive"/> Búsqueda exclusiva</label>
     <button className="btn">Generar con Vacancy Architect</button>
    </ActionForm></>}
  </section>
  {can(actor,'report.read',a.id)&&<section className="card"><h2>Reporte de tiempo y costo operacional</h2>
   <p>Horas: <strong>{report.total_hours}</strong> · Costo: <strong>{mxn(report.total_cost_cents)}</strong> · Días promedio para cubrir: <strong>{report.avg_days_to_fill??'—'}</strong> · SLA incumplidos: <strong>{report.sla_breaches}</strong></p>
   <table><thead><tr><th>Vacante</th><th>Días abierta</th><th>Horas</th><th>Costo</th><th>Costo por contratación</th></tr></thead><tbody>
    {report.rows.map(r=><tr key={r.vacancy_id}><td>{r.title}</td><td>{r.days_open}</td><td>{r.hours}</td><td>{mxn(r.cost_cents)}</td><td>{mxn(r.cost_per_hire_cents)}</td></tr>)}
   </tbody></table>
  </section>}
  <section className="card"><h2>Línea de tiempo</h2><Timeline events={timeline}/></section>
 </main>;
}
