type Practice={id:string;title:string;task?:string;demand?:string};
import LocalizedServer from "../localization/server";
import { Button, Checkbox, TextArea } from "../../ui";
type Answer={practice_id:string;answer:string;evidence_reference:string;revision:number};
export type DraftUnitForReview={
 assignment_id:string;course_key:string;unit_id:string;level_number:number;position:number;title:string;
 practices:Practice[];answers:Answer[];
 guide:{expectedValue?:number;referenceResult?:number;unit?:string;referenceUnit?:string;commonFailure?:string;criticalErrors?:string[]}|null
};
const scores={accuracy:"Precisión y fuentes",analysis:"Alternativas y causalidad",calculation:"Cálculo y límites",ethics:"Ética, autorización y privacidad",deliverable:"Entregable y defensa"} as const;
// Server component: the private guide is rendered only on the authorized reviewer's page.
export default function DraftUnitReview({units}:{units:DraftUnitForReview[]}){
 if(!units.length)return null;
 return <LocalizedServer><section className="card" aria-label="Revisión de unidades de práctica en borrador">
  <span className="pill">Borrador · sin certificación</span>
  <h2>Unidades de práctica pendientes de revisión</h2>
  <p>Revisa las cinco prácticas juntas. La unidad se aprueba solo con las cinco puntuaciones de al menos 3, ningún error crítico y el umbral del nivel (80 a 90). No es una evaluación laboral.</p>
  {units.map(u=>{const expected=u.guide?.expectedValue??u.guide?.referenceResult;const unit=u.guide?.unit??u.guide?.referenceUnit;
   return <article className="card" key={u.assignment_id+u.unit_id}>
   <h3>{u.course_key.replaceAll("_"," ")} · Nivel {u.level_number} · Unidad {u.position}: {u.title}</h3>
   {u.guide&&<details><summary>Guía privada del revisor</summary>
    {expected!==undefined&&<p>Valor de referencia del cálculo: {expected} {unit}</p>}
    {u.guide.commonFailure&&<p>Error frecuente: {u.guide.commonFailure}</p>}
    {u.guide.criticalErrors&&<ul>{u.guide.criticalErrors.map(e=><li key={e}>{e}</li>)}</ul>}
   </details>}
   {u.practices.map(p=>{const a=u.answers.find(x=>x.practice_id===p.id);return <div className="card" key={p.id}>
    <h4>{p.title}</h4><p>{p.task??p.demand}</p>
    {a?<><p>Intento {a.revision}</p><p translate="no" style={{whiteSpace:"pre-wrap"}}>{a.answer}</p><p>Referencia aportada: <span translate="no">{a.evidence_reference}</span></p></>:<p>Sin entrega.</p>}
   </div>;})}
   <form action="/api/teams/course-unit-review" method="post">
    <input type="hidden" name="assignment_id" value={u.assignment_id}/><input type="hidden" name="unit_id" value={u.unit_id}/>
    {(Object.keys(scores) as (keyof typeof scores)[]).map(k=><label key={k}>{scores[k]} (0–4)
     <input name={"score_"+k} type="number" min="0" max="4" step="1" defaultValue="3" required/></label>)}
    <TextArea label="Observaciones y justificación" name="feedback" maxLength={3000} minLength={40} isRequired rows={4} />
    <Checkbox name="critical_error">Error crítico sin resolver</Checkbox>
    <Button type="submit">Registrar revisión de la unidad</Button>
   </form>
  </article>;})}
 </section></LocalizedServer>;
}
