import {notFound,redirect} from "next/navigation";
import {workspaceUser} from "../../../lib/workspace-server";
import LocalizedContent from "../../components/localization/server";
import intensive from "../../../docs/academy/faro-seven-intensive-programs.DRAFT.json";
import {FARO_ACCOUNT,FARO_RISKS,SYNTHETIC_COURSE_CASES,SYNTHETIC_TICKETS,
 POSTMORTEMS,simulateSyntheticRenewal,calculateSyntheticResidualRisk,
 syntheticDeskSummary,simulateGitWorkflow} from "../../../lib/garciloga4-synthetic-workbench";

export const dynamic="force-dynamic";
export const metadata={title:"Laboratorio Faro · BORRADOR interno | Garciloga",
 robots:{index:false,follow:false}};
/**
 * Owner-only educational preview. OFF for everyone, by default.
 * Neither students nor platform staff can reach the draft while offline QA
 * is in progress. No real customer data, writes, Stripe, or external APIs.
 */
export default async function SyntheticFaroPreview(){
 if(process.env.GARCILOGA_FARO_INTERNAL_PREVIEW!=="1")notFound();
 const session=await workspaceUser();
 if(!session)redirect("/login");
 if(session.profile?.status!=="active"||session.profile.role!=="owner")notFound();
 const desk=syntheticDeskSummary(SYNTHETIC_TICKETS);
 const renewal=simulateSyntheticRenewal(FARO_ACCOUNT,0.3);
 const git=simulateGitWorkflow(["open_issue","create_branch","open_pr","review_pr"]);
 return <LocalizedContent><main className="wrap" aria-labelledby="synthetic-preview-title">
   <section className="card">
     <span className="pill">Prueba interna · OFF por defecto · no comercial</span>
     <h1 id="synthetic-preview-title">Faro · Laboratorio empresarial ficticio</h1>
     <p>Vista didáctica exclusiva del propietario. Estos datos son completamente
        inventados: no evalúan a personas reales, no modifican cursos,
        no afectan progreso o cobros y no se conectan a otras empresas.</p>
   </section>
   <section className="card" aria-labelledby="desk-title">
     <h2 id="desk-title">Mesa de ayuda y conocimiento</h2>
     <p>{desk.count} casos sintéticos: {desk.open} abiertos, {desk.escalated} escalados,
       {desk.resolved} resueltos. No representa un SLA real.</p>
     <ul>{SYNTHETIC_TICKETS.map(x=><li key={x.id}>
       <strong>{x.id}</strong> · {x.cause} · {x.status}
       </li>)}</ul>
   </section>
   <section className="card" aria-labelledby="renewal-title">
     <h2 id="renewal-title">Cartera y renovación de prueba</h2>
     <p>Valor base ficticio: {(FARO_ACCOUNT.annualValueCents/100).toLocaleString("es-MX")}.
      Ejemplo con descuento hipotético del 30 %: {(renewal.revenueCents/100).toLocaleString("es-MX")}.
      Contribución estimada: {(renewal.contributionCents/100).toLocaleString("es-MX")}.</p>
     <p>Un descuento necesita autorización humana. No es una oferta ni un cálculo fiscal.</p>
     <h3>Matriz GRC de práctica</h3>
     <ul>{FARO_RISKS.map(r=><li key={r.riskId}>
       {r.riskId}: riesgo inicial {calculateSyntheticResidualRisk(r).inherent};
       residual ilustrativo {calculateSyntheticResidualRisk(r).residual}
     </li>)}</ul>
   </section>
   <section className="card" aria-labelledby="topics-title">
     <h2 id="topics-title">Siete prácticas integradas en desarrollo</h2>
     <ol>{SYNTHETIC_COURSE_CASES.map(s=><li key={s.id}>
       <h3>{s.title}</h3><p>{s.situation}</p>
       <p><strong>Evidencia exigida:</strong> {s.coreEvidence.join("; ")}.</p>
       <p><strong>Riesgo crítico:</strong> {s.criticalFailure}.</p>
       </li>)}</ol>
   </section>
   <section className="card" aria-labelledby="intensive-title">
     <h2 id="intensive-title">Rutas intensivas de práctica · solo borrador</h2>
     <p>Siete rutas con cinco etapas cada una (35 prácticas), evidencia, decisiones
       alternativas y revisión humana antes de avanzar. Este catálogo NO modifica
       el progreso de alumnos ni contiene respuestas oficiales para exámenes.</p>
     {intensive.programs.map(program=><details key={program.id}>
       <summary><strong>{program.title}</strong> · 5 etapas</summary>
       <p><strong>Objetivo:</strong> {program.skillGoal}</p>
       <p><strong>Hechos de partida:</strong> {program.inputMetrics.join(" · ")}</p>
       <details>
         <summary><strong>Desafío integrador: tres estrategias defendibles</strong></summary>
         <p>{program.integratedCapstone.scenario}</p>
         <ul>{program.integratedCapstone.strategies.map(strategy=><li key={strategy.title}>
           <strong>{strategy.title}</strong>
           <p>Beneficio: {strategy.benefit}</p>
           <p>Costo: {strategy.cost}</p>
           <p>Riesgo: {strategy.risk}</p>
         </li>)}</ul>
         <p><strong>Cálculos y comparaciones:</strong> {program.integratedCapstone.requiredCalculations.join("; ")}</p>
         <p><strong>Revisión humana:</strong> {program.integratedCapstone.humanReviewerQuestions.join(" · ")}</p>
       </details>
       {program.stages.map(stage=><details key={stage.id}>
         <summary>Etapa {stage.stage}: {stage.name}</summary>
         <p>{stage.scenario}</p>
         <p><strong>Reto:</strong> {stage.learnerTask}</p>
         <p><strong>Alternativas que deben justificarse:</strong></p>
         <ol>{stage.choices.map(choice=><li key={choice.id}>{choice.label}</li>)}</ol>
         <p><strong>Evidencias exigidas:</strong> {stage.evidenceRequirements.join("; ")}</p>
         <p><strong>Pregunta del revisor:</strong> {stage.reviewerChallenge}</p>
         <p><strong>Error crítico:</strong> {stage.criticalMisstep}</p>
         <p>Estado: requiere evaluación independiente; seleccionar una opción o
           escribir «terminé» nunca permite avanzar ni certificar.</p>
       </details>)}
     </details>)}
   </section>
   <section className="card" aria-labelledby="review-title">
     <h2 id="review-title">Incidentes retrospectivos y Git simulado</h2>
     <ul>{POSTMORTEMS.map(p=><li key={p.id}>{p.headline} · {p.impact}</li>)}</ul>
     <p>Git simulado: {git.trace.map(x=>x.action).join(" → ")}.
     Ningún repositorio real fue modificado.</p>
   </section>
   <section className="card">
     <p><strong>Estado:</strong> borrador interno. Para abrirlo en un sandbox controlado
      se requiere activar la bandera de servidor y entrar como propietario.
      No activar en Vercel productivo.</p>
   </section>
 </main></LocalizedContent>;
}
