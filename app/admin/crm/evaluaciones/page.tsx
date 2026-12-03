import 'server-only';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {ClipboardCheck,ShieldCheck,BookOpen,ArrowUpRight} from 'lucide-react';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsStaff} from '../../../../lib/operations-server';
import {supportSession} from '../../../../lib/support-session';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {compareCompetencies} from '../../../../lib/harkat/talent-competency-comparison';
import {candidateShareEligible} from '../../../../lib/talent/employer-shortlists';
import type {Candidate} from '../../../../lib/talent/network/model.ts';
import officialRubrics from '../../../../lib/talent/assessment/official-templates.json';
import '../crm-premium.css';
import '../crm-owner-premium.css';
import '../headhunting/headhunting.css';
import './evaluaciones.css';
import '../headhunting/head-operations.css';
import { Button, Select, TextArea } from "../../../ui";

export const dynamic='force-dynamic';
export const metadata={title:'Evaluaciones · Inteligencia de selección',robots:{index:false,follow:false},referrer:'no-referrer'};
const decisions:Record<string,string>={pending:'Análisis preliminar',recommend:'Recomendar para consideración humana',consider:'Considerar con reservas',not_recommended:'No recomendar para este encargo'};
const date=(iso:string)=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(new Date(iso));
export default async function AssessmentIntelligence({searchParams}:{searchParams:Promise<{case?:string;result?:string}>}){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
 const db=createAdminSupabase();
 const {case:caseId,result}=await searchParams;
 const [requests,orgs]=await Promise.all([
  db.from('talent_employer_requests').select('id,organization_id,position_key,position_title,competencies,observable_criteria,status').order('created_at',{ascending:false}).limit(500),
  db.from('organizations').select('id,name').limit(800)
 ]);
 if(requests.error||orgs.error)throw Error('TALENT_EVALUATION_UNAVAILABLE');
 const cases=requests.data??[];
 let selected=cases.find(r=>r.id===caseId);
 // A direct case link must still work when the overview exceeds its first 500 cases.
 if(!selected&&caseId&&isUuid(caseId)){
  const one=await db.from('talent_employer_requests')
   .select('id,organization_id,position_key,position_title,competencies,observable_criteria,status')
   .eq('id',caseId).maybeSingle();
  if(one.error)throw Error('TALENT_EVALUATION_UNAVAILABLE');
  selected=one.data??undefined;
 }
 const companyNames=new Map((orgs.data??[]).map(x=>[x.id,x.name]));
 if(!selected)return <main className="wrap crm-x crm-owner-ui harkat-headhunter hh-evaluation head-operations">
  <header className="hh-hero"><div className="gx-heading"><p className="gx-eyebrow">PRIVADO · SOLO PROPIETARIO</p><h1>Evaluaciones · Inteligencia de selección</h1>
   <p>Elige un encargo para contrastar competencias declaradas, casos, roleplays y evidencias revisadas. No asignamos contratabilidad automática.</p></div>
   <nav><Link href="/admin/crm/headhunting">Centro de negocios Harkat</Link><Link href="/admin/crm/talent/operaciones">Talent</Link></nav>
  </header><section className="crm-card hh-eval-list"><h2>Encargos empresariales</h2>
  {cases.length?cases.map(c=><p key={c.id}><Link href={'/admin/crm/evaluaciones?case='+encodeURIComponent(c.id)}>{c.position_title} · {companyNames.get(c.organization_id)??'Empresa'}</Link></p>):<p className="gds-empty-inline">Sin encargos de headhunting.</p>}</section></main>;
 const [links,evidence,sessions,recommendations]=await Promise.all([
  db.from('talent_employer_candidate_links').select('id,request_id,candidate_id,consent_status,pipeline_stage').eq('request_id',selected.id).limit(500),
  db.from('talent_employer_case_evidence').select('id,link_id,title,kind,summary,reviewed_at,share_approved').eq('request_id',selected.id).limit(1000),
  db.from('talent_employer_case_sessions').select('id,link_id,kind,title,status,score,result_summary').eq('request_id',selected.id).limit(1000),
  db.from('talent_employer_assessment_recommendations').select('id,link_id,outcome,strengths,gaps,rationale,evidence_summary,created_at').eq('request_id',selected.id).order('created_at',{ascending:false}).limit(1000)
 ]);
 if([links,evidence,sessions].some(x=>x.error))throw Error('TALENT_EVALUATION_UNAVAILABLE');
 // Join only the sessions associated with this employer case; never search other clients' scorecards.
 const currentSessionIds=[...new Set((sessions.data??[]).map(x=>x.id))];
 const scorecards=await db.from('talent_employer_session_scorecards')
  .select('id,session_id,version,criteria,synthesis,limitations,created_at')
  .in('session_id',currentSessionIds.length?currentSessionIds:['00000000-0000-4000-8000-000000000000'])
  .order('created_at',{ascending:false}).limit(1000);
 if(scorecards.error)throw Error('TALENT_EVALUATION_UNAVAILABLE');
 // Fetch only people attached to this case, never the whole Talent Network.
 const candidateIds=[...new Set((links.data??[]).map(link=>link.candidate_id))];
 const people=await db.from('talent_network_candidates')
  .select('id,display_name,skills,status,consents,source,source_id')
  .in('id',candidateIds.length?candidateIds:['00000000-0000-4000-8000-000000000000'])
  .limit(500);
 if(people.error)throw Error('TALENT_EVALUATION_UNAVAILABLE');
 const recommendationsReady=!recommendations.error;
 const official=officialRubrics.find(r=>r.program===selected.position_key);
 const catalogCompetencies:string[]=official?[...new Set(official.criteria.flatMap(r=>r.competencies))]:[];
 const companyCompetencies:string[]=selected.competencies??[];
 const sourceName={catalog:'Catálogo Garciloga',company:'Empresa',both:'Catálogo + empresa'} as const;
 const peopleMap=new Map((people.data??[]).map(x=>[x.id,x as Candidate]));
 const linksData=links.data??[],evidenceData=evidence.data??[],sessionsData=sessions.data??[];
 const limited=linksData.length===500||evidenceData.length===1000||sessionsData.length===1000||
  (recommendations.data??[]).length===1000||(scorecards.data??[]).length===1000;
 return <main className="wrap crm-x crm-owner-ui harkat-headhunter hh-evaluation head-operations">
  <header className="hh-hero"><div className="gx-heading"><p className="gx-eyebrow">INTELIGENCIA DE SELECCIÓN · REVISIÓN HUMANA</p><h1>{selected.position_title}</h1>
   <p>{companyNames.get(selected.organization_id)??'Cliente empresarial'} · Evaluaciones vinculadas al catálogo y criterios concretos del encargo. Todas las recomendaciones son privadas y quedan pendientes de decisión humana.</p></div>
   <nav><Link href="/admin/crm/headhunting">Harkat</Link><Link href={'/admin/crm/talent/operaciones?case='+selected.id}>Aplicar casos y roleplays <ArrowUpRight size={15}/></Link>
   <Link href={'/admin/crm/talent?case='+selected.id}>Expediente Talent</Link></nav>
  </header>
  <nav className="head-operations-jumps" aria-label="Secciones de evaluación"><a href="#criterios">Criterios del encargo</a><a href="#expedientes">Expedientes de evaluación</a></nav>
  {result==='saved'&&<p role="status" className="hh-data-note">Recomendación interna registrada como nueva versión; no se compartió al cliente.</p>}
  <section id="criterios" className="crm-card hh-eval-intro"><div><BookOpen aria-hidden="true"/><h2>Qué se evalúa para este puesto</h2></div>
   <p><strong>Referencia oficial Garciloga:</strong> {catalogCompetencies.length?catalogCompetencies.join(' · '):'Sin rúbrica publicada en este catálogo; se usa el brief empresarial como referencia'}</p>
   <p><strong>Competencias solicitadas por la empresa:</strong> {(selected.competencies??[]).join(' · ')}</p>
   <p>Criterios observables del encargo: {(selected.observable_criteria??[]).join(' · ')}</p>
   {official&&<details className="hh-eval-rubric"><summary>Consultar rúbrica oficial completa · {official.criteria.length} criterios observables</summary>
    <ol>{official.criteria.map((c,i)=><li key={i}><strong>{c.observable}</strong><p>Competencias asociadas: {c.competencies.join(' · ')}</p></li>)}</ol>
   </details>}
   <p className="hh-data-note">Una coincidencia de habilidades declaradas no demuestra desempeño. Solo la evidencia contextual revisada permite fundamentar una recomendación; está prohibido automatizar aceptación o rechazo.</p>
  </section>
  {limited&&<p role="alert" className="hh-data-note">Existen más registros que los incluidos en la vista resumida. Verifica el expediente Talent antes de emitir un dictamen.</p>}
  {!recommendationsReady&&<p role="alert" className="hh-data-note">El repositorio de recomendaciones aún no está disponible en este entorno. Se pueden consultar las evaluaciones existentes, pero el guardado de nuevas recomendaciones requiere migración y pruebas en QA.</p>}
  {linksData.length===0?<section id="expedientes" className="crm-card"><h2>Sin candidatos vinculados</h2><p>Incorpora tú los prospectos desde Talent Network y envía invitaciones privadas por encargo. No existe registro de postulantes abierto.</p><Link href="/admin/talent/sourcing">Ir a Sourcing privado</Link></section>:
  <section id="expedientes" className="hh-eval-candidates" aria-label="Expedientes internos de evaluación">{linksData.map(l=>{
   const person=peopleMap.get(l.candidate_id);
   const allowed=l.consent_status==='accepted'&&candidateShareEligible(person??null);
   const skills:string[]=allowed?person?.skills??[]:[];
   const compared=compareCompetencies(catalogCompetencies,companyCompetencies,skills);
   const matched=compared.filter(x=>x.declared),pending=compared.filter(x=>!x.declared);
   const ev=evidenceData.filter(e=>e.link_id===l.id);
   const relatedSessions=sessionsData.filter(s=>s.link_id===l.id);
   const finished=relatedSessions.filter(s=>s.status==='completed');
   const graded=relatedSessions.flatMap(session=>{
    const record=(scorecards.data??[]).find(x=>x.session_id===session.id);
    return record?[{session,record}]:[];
   });
   const history=(recommendations.data??[]).filter(r=>r.link_id===l.id);
   return <article className="crm-card hh-eval-candidate" key={l.id}>
    <header><div><span className="crm-eyebrow">EXPEDIENTE PRIVADO</span><h2 translate="no">{allowed?person?.display_name:'Persona sin consentimiento vigente para este expediente'}</h2>
     <p>Etapa: {l.pipeline_stage} · Permiso específico: {l.consent_status}</p></div>
     <span className={'hh-light hh-'+(allowed?'green':'amber')}>{allowed?'Autorización vigente':'No presentar ni evaluar'}</span></header>
    {allowed?<><div className="hh-eval-compare">
     <section><h3>Coincidencias declaradas del catálogo y del brief empresarial ({matched.length})</h3>{matched.length?<ul>{matched.map(s=><li key={s.name}>{s.name} · {sourceName[s.source]}</li>)}</ul>:<p>Ninguna coincidencia literal registrada.</p>}</section>
     <section><h3>Competencias por verificar ({pending.length})</h3>{pending.length?<ul>{pending.map(s=><li key={s.name}>{s.name} · {sourceName[s.source]}</li>)}</ul>:<p>Todas aparecen declaradas; aún requieren verificación práctica.</p>}</section>
    </div>
    <div className="hh-eval-evidence"><h3><ClipboardCheck size={17} aria-hidden="true"/> Evidencia profesional</h3>
     {graded.length>0&&<div className="hh-eval-scorecards"><h4>Observaciones estructuradas por criterio · revisión humana</h4>
      <p>Cada valoración es evidencia contextual, no una clasificación ni un resultado de contratación automático.</p>
      {graded.map(({session,record})=><details key={record.id}>
       <summary>{session.title} · scorecard v{record.version}</summary>
       <p>{record.synthesis}</p>
       <ul>{(Array.isArray(record.criteria)?record.criteria:[]).map((c:{name:string;rating:number;evidence:string},i:number)=><li key={i}>
        <strong>{c.name}: {c.rating}/5</strong> · {c.evidence}
       </li>)}</ul>
       <p>Limitaciones: {record.limitations}</p>
      </details>)}
     </div>}
     <p><Link href={'/admin/crm/headhunting/operador?case='+selected.id}>Abrir briefing y scorecards del encargo</Link></p>
     <p>{finished.length} sesiones completadas · {ev.filter(x=>!!x.reviewed_at).length} evidencias revisadas</p>
     <ul>{ev.slice(0,8).map(e=><li key={e.id}><b>{e.title}</b> · {e.reviewed_at?'Revisada':'Pendiente de revisión'} · {e.kind}<p>{e.summary}</p></li>)}</ul>
     {!ev.length&&<p>Registra entrevistas, casos o roleplays y revisa la evidencia desde Talent antes de concluir.</p>}
    </div>
    <section className="hh-eval-recommend"><h3><ShieldCheck size={17} aria-hidden="true"/> Recomendación fundamentada · exclusiva de Garciloga</h3>
     {history[0]&&<div className="hh-recommend-history"><strong>Último dictamen: {decisions[history[0].outcome]??history[0].outcome}</strong>
      <p>{history[0].rationale}</p><small>{date(history[0].created_at)} · {history.length} versión(es) internas</small>
      <details><summary>Consultar historial interno completo</summary><ol>{history.map((h,index)=><li key={h.id}>
       <strong>Versión {history.length-index} · {decisions[h.outcome]??h.outcome}</strong>
       <small> · {date(h.created_at)}</small><p>{h.rationale}</p>
       <p><b>Base observada:</b> {h.evidence_summary}</p>
       {(h.strengths??[]).length>0&&<p><b>Fortalezas:</b> {h.strengths.join(' · ')}</p>}
       {(h.gaps??[]).length>0&&<p><b>Aspectos por verificar:</b> {h.gaps.join(' · ')}</p>}
      </li>)}</ol></details>
     </div>}
     {recommendationsReady&&!limited?<form action="/api/admin/crm/evaluaciones" method="post" className="hh-eval-form">
      <input type="hidden" name="requestId" value={selected.id}/><input type="hidden" name="linkId" value={l.id}/>
      <Select label="Resultado de revisión humana" name="outcome" defaultValue="pending" options={[{ id: "pending", label: "Análisis preliminar" }, { id: "recommend", label: "Recomendar para consideración humana" }, { id: "consider", label: "Considerar con reservas" }, { id: "not_recommended", label: "No recomendar para este encargo" }]} />
      <TextArea label="Fortalezas verificables (una por línea)" name="strengths" maxLength={2000} rows={3} />
      <TextArea label="Brechas a desarrollar o validar (una por línea)" name="gaps" maxLength={2000} rows={3} />
      <TextArea label="Evidencia y contexto examinados" name="evidenceSummary" maxLength={4000} minLength={15} placeholder="Sesión, criterio, observación y limitaciones de la evidencia" isRequired rows={3} />
      <TextArea label="Justificación profesional" name="rationale" maxLength={5000} minLength={25} placeholder="Razones ligadas al puesto y a evidencias, con revisión humana" isRequired rows={4} />
      <Button variant="secondary" type="submit">Guardar nueva versión privada</Button><p className="hh-data-note">No genera decisión automática, correo ni publicación al cliente. Evita datos sensibles y criterios discriminatorios.</p>
     </form>:<p>Guardado temporalmente no disponible: verifica el esquema y que el expediente no esté incompleto.</p>}
    </section></>:<p>No es posible utilizar o presentar nuevas evaluaciones sin verificar las autorizaciones particulares de la persona.</p>}
   </article>;
  })}</section>}
 </main>;
}
