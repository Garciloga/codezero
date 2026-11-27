import 'server-only';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {posthireMilestones,timeRecorded} from '../../../../../lib/harkat/headhunting-15';
import rubric from '../../../../../lib/talent/assessment/official-templates.json';
import '../../crm-premium.css';
import '../../crm-owner-premium.css';
import '../headhunting.css';
import './operador.css';
import '../head-operations.css';
import { Button, DatePicker, Select, TextArea, TextField } from "../../../../ui";

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Operador de búsqueda y evaluación',robots:{index:false,follow:false},referrer:'no-referrer'};
const currencies=['MXN','USD'];
const modes={onsite:'Presencial',hybrid:'Híbrido',remote:'Remoto',unspecified:'Por definir'};
const levels={junior:'Inicial',mid:'Intermedio',senior:'Senior',lead:'Liderazgo',unspecified:'Por definir'};
const urgency={urgent:'Urgente',thirty_days:'En 30 días',sixty_days:'En 60 días',flexible:'Flexible'};
const outcomes={on_track:'Incorporación positiva',attention:'Requiere atención',exited:'Terminó la relación',unknown:'Sin evidencia suficiente'};
const fmt=(iso:string)=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(new Date(iso));
const textValue=(list:string[]|null|undefined)=>Array.isArray(list)?list.join('\n'):'';
const peso=(value:number|null|undefined)=>value==null?undefined:value/100;
export default async function HeadhuntingCaseOperator({searchParams}:{searchParams:Promise<{case?:string;result?:string}>}){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const today=new Date().toISOString().slice(0,10);
 const {case:caseId,result}=await searchParams;
 if(!isUuid(caseId))notFound();
 const db=createAdminSupabase();
 const req=await db.from('talent_employer_requests')
  .select('id,organization_id,position_key,position_title,status,competencies,observable_criteria,requirements,quoted_currency,created_at')
  .eq('id',caseId).maybeSingle();
 if(req.error||!req.data)notFound();
 const r=req.data;
 const [company,briefs,sessions,scorecards,hires,reviews,activities]=await Promise.all([
  db.from('organizations').select('name').eq('id',r.organization_id).maybeSingle(),
  db.from('talent_employer_case_brief_revisions').select('id,revision,budget_min_cents,budget_max_cents,currency,work_mode,seniority,location_text,urgency,decision_maker_role,must_have,nice_to_have,interview_windows,questions_and_notes,created_at').eq('request_id',caseId).order('revision',{ascending:false}).limit(50),
  db.from('talent_employer_case_sessions').select('id,title,kind,status,scheduled_at,criteria,result_summary,score').eq('request_id',caseId).order('created_at',{ascending:false}).limit(200),
  db.from('talent_employer_session_scorecards').select('id,session_id,version,criteria,synthesis,limitations,created_at').eq('request_id',caseId).order('created_at',{ascending:false}).limit(400),
  db.from('talent_employer_hires').select('id,start_date,status,guarantee_end_at').eq('request_id',caseId).order('hired_at',{ascending:false}).limit(200),
  db.from('talent_employer_posthire_reviews').select('id,hire_id,checkpoint,revision,observed_on,outcome,observations,next_action,created_at').eq('request_id',caseId).order('created_at',{ascending:false}).limit(400),
  db.from('talent_employer_case_activities').select('id,request_id,status,due_at,minutes_spent,created_at').eq('request_id',caseId).limit(1200)
 ]);
 if([company,briefs,sessions,scorecards,hires,reviews,activities].some(x=>x.error))
  return <main className="wrap harkat-headhunter"><header className="gx-heading"><h1>Operador privado Harkat</h1></header><p role="alert">Los datos operativos no están disponibles. Revisa la migración y permisos del entorno.</p></main>;
 const latest=briefs.data?.[0];
 const closed=['completed','canceled','rejected'].includes(r.status);
 const elapsed=timeRecorded(activities.data??[]);
 const official=rubric.find(x=>x.program===r.position_key);
 const rubricItems=official?.criteria.slice(0,8)??[];
 const pendingBrief=[
  latest?.budget_min_cents==null||latest?.budget_max_cents==null?'Definir rango de remuneración y moneda':null,
  !latest?.decision_maker_role?'Confirmar responsable de decisión':null,
  !latest?.interview_windows?'Acordar ventanas de entrevista':null,
  !(latest?.must_have?.length)?'Distinguir requisitos imprescindibles':null,
  !latest?.location_text?'Definir ubicación o modalidad':null
 ].filter((x):x is string=>!!x);
 const guidedQuestions=[
  '¿Qué problema empresarial debe resolver la posición '+r.position_title+' en sus primeros 30, 60 y 90 días?',
  '¿Cuáles son las capacidades indispensables y cuáles pueden desarrollarse durante onboarding?',
  '¿Cuál es el rango salarial aprobado, modalidad de trabajo, zona y fecha límite de incorporación?',
  '¿Quién tomará la decisión, con qué criterios y en cuántas rondas de entrevista?',
  '¿Qué señales demostrarían un buen desempeño en un caso o roleplay, sin recurrir a datos sensibles?',
  ...rubricItems.slice(0,3).map(c=>'¿Cómo verificará la empresa este criterio observable? '+c.observable),
  '¿Qué disponibilidad tienen las personas entrevistadoras y cómo se resolverán conflictos de agenda?',
  '¿Qué condiciones comerciales y de garantía deben quedar explícitas antes de iniciar la búsqueda?'
 ];
 const reviewHistory=reviews.data??[];
 const scoreHistory=scorecards.data??[];
 const tooLarge=(sessions.data??[]).length===200||scoreHistory.length===400||reviewHistory.length===400||(activities.data??[]).length===1200;
 const reviewCount=reviewHistory.filter(x=>x.revision===1).length;
 return <main className="wrap crm-x crm-owner-ui harkat-headhunter hh15 head-operations head-case-operator">
  <header className="hh-hero"><div className="gx-heading"><p className="gx-eyebrow">HARKAT · EXPEDIENTE ÚNICO · PROPIETARIO</p><h1>Operador de selección y contratación</h1>
   <p><strong>{r.position_title}</strong> · {company.data?.name??'Cliente empresarial'} · {r.status}</p>
   <p>Información confidencial. El briefing, las entrevistas, las recomendaciones y las revisiones siempre quedan en manos de Garciloga.</p>
  </div><nav><Link href="/admin/crm/headhunting">Cartera Harkat</Link>
   <Link href={'/admin/crm/talent/operaciones?case='+caseId}>Mesa Talent</Link>
   <Link href={'/admin/crm/evaluaciones?case='+caseId}>Evaluaciones</Link>
   <Link href={'/admin/crm/headhunting/costos?case='+caseId}>Rentabilidad</Link>
   <Link href="/admin/crm/headhunting/agenda">Agenda y alertas</Link>
   <Link href="/admin/crm/headhunting/radar">Radar de posiciones</Link></nav>
  </header>
  {result&&<p role="status" className="crm-card hh15-note">{result==='brief_saved'?'Nueva versión del briefing registrada.':result==='scorecard_saved'?'Scorecard humano registrado con evidencia.':'Revisión postcontratación guardada.'}</p>}
  {tooLarge&&<p role="alert">El expediente supera el límite del resumen; consulta la fuente original antes de emitir un informe.</p>}
  <div className="hh15-stats"><article><strong>{latest?'v'+latest.revision:'Pendiente'}</strong><span>Briefing empresarial</span></article>
   <article><strong>{sessions.data?.length??0}</strong><span>Sesiones documentadas</span></article>
   <article><strong>{scoreHistory.length}</strong><span>Scorecards versionados</span></article>
   <article><strong>{Math.floor(elapsed/60)} h {elapsed%60} min</strong><span>Tiempo operativo registrado</span></article>
   <article><strong>{reviewCount}</strong><span>Controles 30/60/90 realizados</span></article>
  </div>
  <nav className="head-operations-jumps" aria-label="Secciones del expediente"><a href="#briefing">Briefing</a><a href="#entrevistas">Entrevistas</a><a href="#garantia">Garantía</a><a href="#circuito">Circuito conectado</a></nav>
  <section id="briefing" className="crm-card hh15-panel"><h2>01 · Briefing empresarial inteligente</h2>
   <details className="hh15-history"><summary>Guion consultivo basado en la posición · {guidedQuestions.length} preguntas</summary>
    <p>Preguntas sugeridas, adaptadas al puesto y a los criterios observables del catálogo. Las respuestas las levanta y valida Garciloga; no hay generación automática de requisitos ni decisiones.</p>
    <ol>{guidedQuestions.map((question,i)=><li key={i}>{question}</li>)}</ol>
   </details>
   {pendingBrief.length>0&&<p className="hh15-note"><strong>Aspectos por completar:</strong> {pendingBrief.join(' · ')}</p>}
   <p>Completa el levantamiento de la vacante con la empresa y guarda una nueva versión auditada. Las competencias del catálogo y el brief original siguen vigentes; ningún cambio crea candidatos ni acuerdos automáticamente.</p>
   {latest&&<details className="hh15-history"><summary>Ver último briefing · versión {latest.revision} · {fmt(latest.created_at)}</summary>
    <p>Presupuesto: {latest.budget_min_cents==null?'Sin mínimo':peso(Number(latest.budget_min_cents))} a {latest.budget_max_cents==null?'sin máximo':peso(Number(latest.budget_max_cents))} {latest.currency}</p>
    <p>Modalidad: {modes[latest.work_mode as keyof typeof modes]} · Nivel: {levels[latest.seniority as keyof typeof levels]} · Urgencia: {urgency[latest.urgency as keyof typeof urgency]}</p>
    <p>Zona: {latest.location_text||'Por definir'} · Decisor: {latest.decision_maker_role||'Por definir'}</p>
    <p>Imprescindibles: {(latest.must_have??[]).join(' · ')||'Sin especificar'}</p>
    <p>Deseables: {(latest.nice_to_have??[]).join(' · ')||'Sin especificar'}</p>
    <p>Disponibilidad: {latest.interview_windows||'Por coordinar'}</p>
    <p>{latest.questions_and_notes}</p>
   </details>}
   {!closed&&<form className="hh15-form" action="/api/admin/crm/headhunting/operador" method="post">
    <input type="hidden" name="action" value="brief"/><input type="hidden" name="requestId" value={caseId}/>
    <div className="hh15-grid">
     <TextField label="Remuneración mínima presupuestada para el puesto" name="budgetMin" defaultValue={String(peso(latest?.budget_min_cents) ?? "")} inputMode="decimal" />
     <TextField label="Remuneración máxima presupuestada para el puesto" name="budgetMax" defaultValue={String(peso(latest?.budget_max_cents) ?? "")} inputMode="decimal" />
     <Select label="Moneda" name="currency" defaultValue={latest?.currency??'MXN'} options={[...currencies.map((c) => ({ id: String(c), label: String(c) }))]} />
     <Select label="Modalidad" name="workMode" defaultValue={latest?.work_mode??'unspecified'} options={[...Object.entries(modes).map(([k,v]) => ({ id: String(k), label: String(v) }))]} />
     <Select label="Nivel" name="seniority" defaultValue={latest?.seniority??'unspecified'} options={[...Object.entries(levels).map(([k,v]) => ({ id: String(k), label: String(v) }))]} />
     <Select label="Urgencia" name="urgency" defaultValue={latest?.urgency??'thirty_days'} options={[...Object.entries(urgency).map(([k,v]) => ({ id: String(k), label: String(v) }))]} />
     <TextField label="Ubicación" name="location" maxLength={180} placeholder="Ciudad, país o remoto" defaultValue={latest?.location_text??''} />
     <TextField label="Responsable de decisión del cliente" name="decisionMaker" maxLength={180} placeholder="Cargo, no contacto personal" defaultValue={latest?.decision_maker_role??''} />
    </div>
    <TextArea label="Competencias indispensables (una por línea)" name="mustHave" maxLength={3300} defaultValue={textValue(latest?.must_have??r.competencies)} rows={4} />
    <TextArea label="Competencias deseables (una por línea)" name="niceToHave" maxLength={3300} defaultValue={textValue(latest?.nice_to_have)} rows={3} />
    <TextArea label="Ventanas de entrevista y disponibilidad (hora y zona)" name="interviewWindows" maxLength={1200} placeholder="Martes 10–13 h CDMX, jueves 16–18 h CDMX" defaultValue={latest?.interview_windows??''} rows={2} />
    <TextArea label="Levantamiento consultivo y preguntas aclaradas" name="questionsAndNotes" maxLength={5000} minLength={20} placeholder="Objetivos del puesto, resultados de 90 días, condiciones, criterios no negociables, metodología de entrevistas y riesgos" defaultValue={latest?.questions_and_notes??''} isRequired rows={5} />
    <p className="hh15-note">El rango anterior corresponde al presupuesto de remuneración del puesto, no a los honorarios comerciales de Garciloga. Guardado por versión; no sobrescribe el briefing previo. Datos de compensación solo para el propietario.</p>
    <Button variant="secondary" type="submit">Guardar nueva versión del briefing</Button>
   </form>}
  </section>
  <section id="entrevistas" className="crm-card hh15-panel"><h2>05–07 · Entrevistas, scorecards y simulaciones</h2>
   <p>Las sesiones, casos y roleplays siguen ejecutándose en la <Link href={'/admin/crm/talent/operaciones?case='+caseId}>Mesa Talent</Link>. Aquí puedes registrar la evaluación estructurada de cada sesión. Las calificaciones de 1 a 5 son observaciones humanas por criterio; no forman un ranking automático de candidatos.</p>
   {rubricItems.length>0&&<details className="hh15-history"><summary>Consultar criterios de la posición ({rubricItems.length} mostrados)</summary>
    <ul>{rubricItems.map((x,i)=><li key={i}>{x.observable} · {x.competencies.join(', ')}</li>)}</ul></details>}
   {!(sessions.data??[]).length?<p>Programa una entrevista o ejercicio en Talent para habilitar un scorecard.</p>:
    <div className="hh15-cards">{(sessions.data??[]).map(session=>{
     const versions=scoreHistory.filter(x=>x.session_id===session.id).sort((a,b)=>b.version-a.version);
     const firstCriterion=rubricItems[0]?.observable.slice(0,160)??'Competencia observada';
     return <article className="hh15-subcard" key={session.id}>
      <h3>{session.title}</h3><p>{session.kind} · {session.status}{session.scheduled_at?' · '+fmt(session.scheduled_at):''}</p>
      {session.result_summary&&<p>Resultado registrado: {session.result_summary}</p>}
      {versions[0]&&<details className="hh15-history"><summary>Último scorecard · v{versions[0].version}, {fmt(versions[0].created_at)}</summary>
       <p>{versions[0].synthesis}</p>
       <ul>{(Array.isArray(versions[0].criteria)?versions[0].criteria:[]).map((c:{name:string;rating:number;evidence:string},i:number)=><li key={i}><strong>{c.name}: {c.rating}/5</strong> · {c.evidence}</li>)}</ul>
       <p>Limitaciones: {versions[0].limitations}</p>
       <small>{versions.length} versión(es) auditadas en este expediente.</small>
      </details>}
      {['in_progress','completed'].includes(session.status)&&<details><summary>Registrar nueva versión del scorecard</summary>
       <form action="/api/admin/crm/headhunting/operador" method="post" className="hh15-form">
        <input type="hidden" name="action" value="scorecard"/><input type="hidden" name="requestId" value={caseId}/><input type="hidden" name="sessionId" value={session.id}/>
        {[1,2,3,4,5,6].map(i=><fieldset className="hh15-criterion" key={i}>
         <legend>Criterio {i}{i===1?' (obligatorio)':' (opcional)'}</legend>
         <TextField label="Competencia o conducta observada" name={'criterion'+i} maxLength={160} minLength={3} defaultValue={i===1?firstCriterion:undefined} isRequired />
         <label>Valoración humana<select name={'rating'+i} required={i===1} defaultValue=""><option value="">No calificado</option>{[1,2,3,4,5].map(v=><option value={v} key={v}>{v} / 5</option>)}</select></label>
         <TextArea label="Evidencia concreta" name={'evidence'+i} maxLength={1200} minLength={10} placeholder="Situación, respuesta y comportamiento observado" isRequired rows={2} />
        </fieldset>)}
        <TextArea label="Síntesis profesional" name="synthesis" maxLength={3000} minLength={20} isRequired rows={3} />
        <TextArea label="Limitaciones de la evaluación" name="limitations" maxLength={2000} minLength={10} placeholder="Qué quedó sin verificar o requeriría entrevista adicional" isRequired rows={2} />
        <Button variant="secondary" type="submit">Guardar scorecard humano</Button>
       </form>
      </details>}
     </article>;
    })}</div>}
  </section>
  <section id="garantia" className="crm-card hh15-panel"><h2>12–13 · Garantía y revisiones postcontratación 30/60/90</h2>
   <p>Las garantías contractuales se tramitan desde Talent. Los hitos 30/60/90 se programan desde la fecha real de ingreso; solo se consideran completados cuando un responsable registra una observación.</p>
   {!(hires.data??[]).length?<p>No hay contrataciones confirmadas en este encargo.</p>:<div className="hh15-cards">
    {(hires.data??[]).map((hire,index)=>{
     const moments=posthireMilestones(hire.start_date,reviewHistory,hire.id);
     return <article className="hh15-subcard" key={hire.id}>
      <h3>Incorporación {index+1} · {hire.status}</h3><p>Inicio: {hire.start_date} · Garantía: {hire.guarantee_end_at??'No contratada'}</p>
      <div className="hh15-milestones">{moments.map(m=><span key={m.checkpoint} className={m.reviewed?'hh15-done':m.eligible?'hh15-due':''}>
       Día {m.checkpoint}: {m.due} · {m.reviewed?'Observado':m.eligible?'Pendiente':'Programado'}</span>)}</div>
      {(moments.some(m=>m.eligible))&&<form action="/api/admin/crm/headhunting/operador" method="post" className="hh15-form">
       <input type="hidden" name="action" value="posthire"/><input type="hidden" name="requestId" value={caseId}/><input type="hidden" name="hireId" value={hire.id}/>
       <Select label="Hito observado" name="checkpoint" mark="required" options={[...moments.filter(m=>m.eligible).map((m) => ({ id: String(m.checkpoint), label: String(`Día ${m.checkpoint}${m.reviewed?' · Actualizar versión':''}`) }))]} />
       <DatePicker label="Fecha real de observación" name="observedOn" defaultValue={today} mark="required" />
       <label>Resultado<select name="outcome">{Object.entries(outcomes).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
       <TextArea label="Observación comprobable" name="observations" maxLength={3000} minLength={20} isRequired rows={3} />
       <TextField label="Próxima acción" name="nextAction" maxLength={500} placeholder="Acuerdo concreto y responsable" />
       <Button variant="secondary" type="submit">Guardar revisión real</Button>
      </form>}
      {reviewHistory.filter(x=>x.hire_id===hire.id).map(x=><details key={x.id} className="hh15-history">
       <summary>Revisión día {x.checkpoint} · v{x.revision} · {x.observed_on}</summary>
       <p>{outcomes[x.outcome as keyof typeof outcomes]??x.outcome}: {x.observations}</p>
       {x.next_action&&<p>Siguiente acción: {x.next_action}</p>}
      </details>)}
     </article>;
    })}</div>}
  </section>
  <section id="circuito" className="crm-card hh15-panel"><h2>02–04, 08–11 y 14 · Circuito conectado</h2>
   <p><strong>Tiempo de trabajo registrado:</strong> {Math.floor(elapsed/60)} horas y {elapsed%60} minutos. Es tiempo operativo, no costo imputado ni utilidad contable.</p>
   <div className="hh15-links">
    <Link href={'/admin/crm/talent?case='+caseId}>Orden y shortlist empresarial</Link>
    <Link href="/admin/talent/sourcing">CRM privado de prospectos</Link>
    <Link href={'/admin/crm/evaluaciones?case='+caseId}>Compatibilidad, evidencias y recomendaciones</Link>
    <Link href={'/admin/crm/talent/operaciones?case='+caseId}>Ofertas, cliente, reemplazos y actividades</Link>
    <Link href={'/admin/crm/headhunting/costos?case='+caseId}>Costos, tiempo y margen</Link>
    <Link href="/admin/crm/headhunting/agenda">Agenda, disponibilidad y SLA</Link>
    <Link href="/admin/crm/headhunting/radar">Radar de demanda por posición</Link>
   </div>
  </section>
 </main>;
}
