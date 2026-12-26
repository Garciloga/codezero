import LocalizedServer from "../localization/server";
import {draftExpandedCurriculum} from "../../../lib/draft-expanded-curriculum";
import { Button, Checkbox, TextArea } from "../../ui";
type Decision={
 course_key:string;
 id:string;level_number:number;unit_number:number;phase_number:number;
 option_key:string;reasoning:string;evidence_reference:string;revision:number
};
export default function DraftDecisionReview({decisions}:{decisions:Decision[]}){
 if(!decisions.length)return null;
 return <LocalizedServer><section className="card" aria-label="Revisión de decisiones de cursos en borrador">
 <span className="pill">Borrador · sin certificación</span>
 <h2>Revisión de decisiones pendientes</h2>
 <p>Estas simulaciones no certifican habilidades ni modifican el progreso publicado. Solo responsables autorizados pueden revisar una entrega y registrar evidencia.</p>
 {decisions.map(d=>{const pack=draftExpandedCurriculum(d.course_key.replaceAll("_","-"));
  const lesson=pack?.levels[d.level_number-1]?.lessons[d.unit_number-1];
  const phase=lesson?.decision.phases[d.phase_number-1];
  const selected=phase?.alternatives.find(a=>a.id===d.option_key);
  return <article key={d.id} className="card">
   <h3>Nivel {d.level_number} · Unidad {d.unit_number} · Fase {d.phase_number}</h3>
   {lesson&&phase&&<section><p>{lesson.teaching}</p><p>{phase.pressure}</p><ul>{phase.alternatives.map(alt=><li key={alt.id}>{alt.id.toUpperCase()}. {alt.action} — {alt.benefit} / {alt.risk}</li>)}</ul></section>}
   <p>Opción razonada: {d.option_key.toUpperCase()} · Revisión {d.revision}</p>{selected&&<div className="card"><p><b>Consecuencia simulada de la decisión:</b> {selected.consequence}</p><p><b>Contexto competencial:</b> {selected.competencyContext}. Contrasta esta evidencia con la rúbrica, no infieras personalidad.</p><p><b>Versión académica:</b> {selected.scenarioVersion}. El revisor debe comprobar si el caso cambió desde que fue contestado.</p><p><b>Prueba exigida:</b> {selected.evidenceRequired}</p></div>}
   <p><span translate="no">{d.reasoning}</span></p><p>Referencia aportada: <span translate="no">{d.evidence_reference}</span></p>
   <form action="/api/teams/course-decision-review" method="post">
    <input type="hidden" name="decision_id" value={d.id}/>
    {(["accuracy","analysis","decisions","privacy","evidence"] as const).map((k)=>
     <label key={k}>{({accuracy:"Precisión",analysis:"Análisis",decisions:"Decisiones",privacy:"Privacidad",evidence:"Evidencia"} as Record<string,string>)[k]} (0–4)
     <input name={"score_"+k} type="number" min="0" max="4" step="1" defaultValue="3" required/></label>)}
    <TextArea label="Observaciones y justificación" name="feedback" maxLength={3000} minLength={40} isRequired rows={4} />
    <Checkbox name="critical_error">Error crítico sin resolver</Checkbox>
    <Button type="submit">Registrar revisión humana</Button>
    <p>La aprobación depende de cinco puntuaciones, cero errores críticos y un umbral progresivo. No es un acto automático de evaluación laboral.</p>
   </form>
 </article>})}
 </section></LocalizedServer>;
}
