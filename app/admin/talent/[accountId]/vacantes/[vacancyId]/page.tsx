import Link from 'next/link';
import {notFound} from 'next/navigation';
import {talentSession} from '../../../../../../lib/talent/crm/server';
import {SERVICE_TIER_LABELS,VACANCY_STATUS_LABELS,VACANCY_TRANSITIONS,WORK_KINDS,TalentError} from '../../../../../../lib/talent/crm/contract';
import {can,isEditableVacancy} from '../../../../../../lib/talent/crm/domain';
import {ActionForm,Result,Timeline,mxn} from '../../../ui';

export const dynamic='force-dynamic';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Vacancy Architect workspace: editable profile, competency scorecard, pipeline/SLA and safe state changes. */
export default async function VacancyPage({params,searchParams}:{params:Promise<{accountId:string;vacancyId:string}>;searchParams:Promise<{result?:string}>}){
 const session=await talentSession();if(!session)notFound();
 const {accountId,vacancyId}=await params,{result}=await searchParams;
 if(!UUID.test(accountId)||!UUID.test(vacancyId))notFound();
 const {crm,actor}=session;
 const b=await crm.vacancyBundle(accountId,vacancyId).catch(e=>{if(e instanceof TalentError&&['FORBIDDEN','NOT_FOUND'].includes(e.code))return null;throw e;});
 if(!b)notFound();
 const {vacancy:v,account,contract,contracts,candidates,sla,shortlist,logs,timeline}=b;
 const here=`/admin/talent/${account.id}/vacantes/${v.id}`,hidden={account_id:account.id,vacancy_id:v.id,version:v.version};
 const editable=isEditableVacancy(v)&&can(actor,'vacancy.write',account.id);
 const recruiting=['sourcing','interviewing','offer'].includes(v.status);
 const p=v.profile;
 const transitions=VACANCY_TRANSITIONS[v.status].filter(to=>can(actor,to==='archived'?'vacancy.archive':to==='approved'?'vacancy.approve':'vacancy.write',account.id));
 return <main className="wrap talent">
  <p><Link prefetch={false} href={'/admin/talent/'+account.id}>← {account.name}</Link></p>
  <h1>{v.title} <span className="pill" data-testid="vacancy-status">{VACANCY_STATUS_LABELS[v.status]}</span>{v.exclusive&&<span className="pill">Exclusiva</span>}</h1>
  <Result code={result}/>
  <section className="card"><h2>Problema operativo y requisitos</h2>
   <p>{v.operational_problem}</p>
   <p>Seniority: {v.seniority} · Modalidad: {v.work_mode} · Presupuesto: {mxn(v.budget_min_cents)} – {mxn(v.budget_max_cents)} · Servicio: {contract?SERVICE_TIER_LABELS[contract.tier]:'Sin asignar'}</p>
   <ul>{v.requirements.skills.map(s=><li key={s.name}>{s.name} · nivel {s.level}/5{s.required&&' · indispensable'}</li>)}</ul>
   {editable&&<ActionForm action="update_vacancy" hidden={hidden} returnTo={here} className="grid grid3" label="Editar requisitos">
    <label>Título<input name="title" defaultValue={v.title} required maxLength={120}/></label>
    <label>Presupuesto mínimo MXN<input name="budget_min" defaultValue={v.budget_min_cents==null?'':String(v.budget_min_cents/100)}/></label>
    <label>Presupuesto máximo MXN<input name="budget_max" defaultValue={v.budget_max_cents==null?'':String(v.budget_max_cents/100)}/></label>
    <label>Skills<textarea name="skills" defaultValue={v.requirements.skills.map(s=>`${s.name}:${s.level}${s.required?':req':''}`).join('\n')}/></label>
    <label>Servicio<select name="contract_id" defaultValue={v.contract_id??''}><option value="">Sin asignar</option>{contracts.filter(c=>c.status==='active'||c.id===v.contract_id).map(c=><option key={c.id} value={c.id}>{SERVICE_TIER_LABELS[c.tier]}</option>)}</select></label>
    <label><input type="checkbox" name="exclusive" defaultChecked={v.exclusive}/> Exclusiva</label>
    <button className="btn secondary">Guardar requisitos</button>
   </ActionForm>}
  </section>
  <section className="card"><h2>Estado y SLA</h2>
   <p>SLA de shortlist: {shortlist.due_days} días · transcurridos {shortlist.elapsed}{shortlist.met&&' · cumplido'}{shortlist.breached&&<strong> · incumplido</strong>}</p>
   <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{transitions.map(to=>
    <ActionForm key={to} action="transition" hidden={{...hidden,status:to}} returnTo={here} label={'Pasar a '+VACANCY_STATUS_LABELS[to]}>
     {to==='cancelled'&&<input name="reason" placeholder="Motivo" maxLength={300} aria-label="Motivo de cancelación"/>}
     <button className={to==='cancelled'||to==='archived'?'btn secondary':'btn'}>Pasar a {VACANCY_STATUS_LABELS[to]}</button>
    </ActionForm>)}</div>
  </section>
  <section className="card"><h2>Perfil (Vacancy Architect)</h2>
   {p&&!editable&&<><p>{p.summary}</p><p><strong>Misión:</strong> {p.mission}</p></>}
   {p&&editable&&<ActionForm action="edit_profile" hidden={hidden} returnTo={here} className="grid grid2" label="Editar perfil">
    <label>Resumen<textarea name="summary" defaultValue={p.summary} required/></label>
    <label>Misión<textarea name="mission" defaultValue={p.mission} required/></label>
    <label>Responsabilidades<textarea name="responsibilities" defaultValue={p.responsibilities.join('\n')}/></label>
    <label>Resultados a 90 días<textarea name="outcomes_90d" defaultValue={p.outcomes_90d.join('\n')}/></label>
    <label>Indispensables<textarea name="must_have" defaultValue={p.must_have.join('\n')}/></label>
    <label>Deseables<textarea name="nice_to_have" defaultValue={p.nice_to_have.join('\n')}/></label>
    <label style={{gridColumn:'1/-1'}}>Scorecard (Competencia|peso|descripción|indicador; indicador) · los pesos suman 100
     <textarea name="scorecard" rows={8} defaultValue={v.scorecard.map(c=>`${c.competency}|${c.weight}|${c.description}|${c.indicators.join('; ')}`).join('\n')}/></label>
    <button className="btn">Guardar perfil y scorecard</button>
   </ActionForm>}
   {editable&&<ActionForm action="regenerate_profile" hidden={hidden} returnTo={here}><button className="btn secondary">Regenerar borrador</button></ActionForm>}
   <h3>Scorecard por competencias</h3>
   <table><thead><tr><th>Competencia</th><th>Peso</th><th>Indicadores</th></tr></thead><tbody>
    {v.scorecard.map(c=><tr key={c.competency}><td>{c.competency}</td><td>{c.weight}%</td><td>{c.indicators.join(' · ')}</td></tr>)}
   </tbody></table>
  </section>
  <section className="card"><h2>Pipeline</h2>
   <ol>{v.pipeline.map(s=><li key={s.key}>{s.label} · SLA {s.sla_days} días · {candidates.filter(c=>c.stage===s.key&&c.status==='active').length} activos</li>)}</ol>
   {editable&&<ActionForm action="set_pipeline" hidden={hidden} returnTo={here} label="Configurar pipeline">
    <label>Etapas (clave|Etiqueta|días SLA)<textarea name="pipeline" rows={5} defaultValue={v.pipeline.map(s=>`${s.key}|${s.label}|${s.sla_days}`).join('\n')}/></label>
    <button className="btn secondary">Guardar etapas</button>
   </ActionForm>}
   <table><thead><tr><th>Candidato</th><th>Etapa</th><th>Días</th><th>Estado</th><th></th></tr></thead><tbody>
    {candidates.map((c,i)=><tr key={c.id}><td>{c.display_name}</td><td>{v.pipeline.find(s=>s.key===c.stage)?.label??c.stage}</td>
     <td>{sla[i]?<>{sla[i]!.days_in_stage}/{sla[i]!.sla_days}{sla[i]!.breached&&<strong> SLA</strong>}</>:'—'}</td><td>{c.status}</td>
     <td>{recruiting&&c.status==='active'&&can(actor,'pipeline.write',account.id)&&<ActionForm action="move_candidate" hidden={{account_id:account.id,vacancy_id:v.id,candidate_id:c.id,version:c.version}} returnTo={here} label={'Mover '+c.display_name}>
      <select name="stage" defaultValue={c.stage} aria-label="Etapa">{v.pipeline.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select>
      <select name="status" defaultValue="" aria-label="Resultado"><option value="">Sigue activo</option><option value="hired">Contratado</option><option value="rejected">Descartado</option><option value="withdrawn">Se retiró</option></select>
      <button className="btn secondary">Actualizar</button></ActionForm>}</td></tr>)}
   </tbody></table>
   {recruiting&&can(actor,'pipeline.write',account.id)&&<ActionForm action="add_candidate" hidden={{account_id:account.id,vacancy_id:v.id}} returnTo={here} className="grid grid2" label="Agregar candidato">
    <label>Nombre visible del candidato<input name="display_name" required minLength={2} maxLength={120}/></label><button className="btn secondary">Agregar al pipeline</button>
   </ActionForm>}
  </section>
  <section className="card"><h2>Tiempo y costo operativo</h2>
   <p>{Math.round(logs.reduce((a,l)=>a+l.minutes,0)/6)/10} h · {mxn(logs.reduce((a,l)=>a+l.cost_cents,0))}</p>
   {v.status!=='archived'&&can(actor,'worklog.write',account.id)&&<ActionForm action="log_work" hidden={{account_id:account.id,vacancy_id:v.id}} returnTo={here} className="grid grid4" label="Registrar tiempo">
    <label>Actividad<select name="kind">{WORK_KINDS.map(k=><option key={k} value={k}>{k}</option>)}</select></label>
    <label>Minutos<input name="minutes" type="number" min={1} max={1440} required/></label>
    <label>Costo MXN<input name="cost" inputMode="decimal"/></label>
    <button className="btn secondary">Registrar</button>
   </ActionForm>}
  </section>
  <section className="card"><h2>Línea de tiempo</h2><Timeline events={timeline}/></section>
 </main>;
}
