import {notFound,redirect} from "next/navigation";
import Link from "next/link";
import LocalizedContent from "../../components/localization/server";
import {workspaceUser} from "../../../lib/workspace-server";
import {draftCoursesActive} from "../../../lib/draft-course-assignment-policy";
import {draftExpandedCurriculum} from "../../../lib/draft-expanded-curriculum";
import {draftBranchPressure,draftBranchTrace,type DraftBranchChoice} from "../../../lib/draft-branch-scenarios";
import {buttonClass} from "../../ui";
import styles from "../draft-workspace.module.css";
import { Button, Select, TextArea, TextField } from "../../ui";
export const dynamic="force-dynamic";
export const metadata={title:"Progreso de decisiones en borrador · Garciloga",robots:{index:false,follow:false}};
type Assignment={id:string;course_key:string;competency:string;emphasis:string;organization_id:string};
type Decision={id:string;assignment_id:string;level_number:number;unit_number:number;phase_number:number;revision:number;status:string;option_key:string};
const indexOfDecision=(d:{level_number:number;unit_number:number;phase_number:number})=>(d.level_number-1)*18+(d.unit_number-1)*3+(d.phase_number-1);
export default async function DraftProgress(){
 if(!draftCoursesActive())notFound();
 const ctx=await workspaceUser();if(!ctx)redirect("/login");
 const [a,d]=await Promise.all([
  ctx.supabase.from("organization_course_assignment_drafts").select("id,course_key,competency,emphasis,organization_id").eq("user_id",ctx.user.id).eq("status","draft"),
  ctx.supabase.from("organization_course_decision_drafts").select("id,assignment_id,level_number,unit_number,phase_number,revision,status,option_key").eq("user_id",ctx.user.id).order("level_number").order("unit_number").order("phase_number")
 ]);
 if(a.error||d.error) return <LocalizedContent><main className={`wrap ${styles.page}`}><header className="gx-heading"><h1>Práctica de decisiones · Borrador</h1></header><p className={styles.notice}>La base de pruebas no está preparada para cargar tus entregas.</p></main></LocalizedContent>;
 const assignments=(a.data??[]) as Assignment[],decisions=(d.data??[]) as Decision[];
 return <LocalizedContent><main className={`wrap ${styles.page}`}>
  <header className={styles.header}><div className="gx-heading"><p className="gx-eyebrow">Borrador · revisión humana</p><h1>Decisiones, revisiones y evidencia</h1><p>Aquí se guardan decisiones y revisiones de cursos en borrador. No acreditan un curso, no cambian tus certificados ni sustituyen las cinco prácticas por unidad.</p></div><Link prefetch={false} href="/dashboard" className={buttonClass({variant:'secondary'})}>Ir al panel</Link></header>
  {assignments.length===0&&<section className={styles.panel}><p className={styles.notice}>No tienes asignaciones de prueba activas. Un responsable autorizado puede crear una desde tu ficha de empresa.</p></section>}
  {assignments.map(assignment=>{
   const steps=decisions.filter(x=>x.assignment_id===assignment.id),byPos=new Map(steps.map(x=>[indexOfDecision(x),x]));
   let next=0;while(next<270&&byPos.get(next)?.status==="approved")next++;
   const current=byPos.get(next),level=Math.floor(next/18)+1,unit=Math.floor((next%18)/3)+1,phase=next%3+1;
   const teaching=draftExpandedCurriculum(assignment.course_key.replaceAll("_","-"));
   const unitPlan=teaching?.levels[level-1]?.lessons[unit-1];
   const phaseCase=unitPlan?.decision.phases[phase-1];
   const unitChoices=([1,2,3] as const).map(p=>{
    const record=byPos.get((level-1)*18+(unit-1)*3+(p-1));
    return record?.status==="approved"&&["a","b","c"].includes(record.option_key)?record.option_key as DraftBranchChoice:null;
   });
   const trace=unitPlan?draftBranchTrace(unitPlan.decision.phases,unitChoices):null;
   const lastChoice=phase>1?unitChoices[phase-2]:null;
   const branchPressure=unitPlan?draftBranchPressure(unitPlan.decision.phases,phase-1,lastChoice):"";
   // Only approved simulated decisions may feed the next unit's narrative.
   const preceding=next>0?byPos.get(next-1):null;
   const priorIndex=next-1;
   const priorLevel=Math.floor(priorIndex/18)+1,priorUnit=Math.floor((priorIndex%18)/3)+1;
   const precedingLesson=phase===1&&next>0?teaching?.levels[priorLevel-1]?.lessons[priorUnit-1]:null;
   const priorConsequence=precedingLesson&&preceding?.status==="approved"?
     precedingLesson.decision.phases[2].alternatives.find(a=>a.id===preceding.option_key)?.consequence:"";
   return <section className={styles.panel} key={assignment.id}>
    <h2>{assignment.course_key.replaceAll("_"," ")}</h2><p>Competencia principal: {assignment.competency} · Intensidad: {assignment.emphasis}</p>
    <p>Decisiones aprobadas en esta simulación: {steps.filter(x=>x.status==="approved").length}/270. Esto no equivale al progreso académico publicado.</p>
    {steps.length>0&&<ul className={styles.history}>{steps.slice(-8).map(x=><li key={x.id}>N{x.level_number} U{x.unit_number} F{x.phase_number} — {x.status==="approved"?"Revisión aprobada":x.status==="needs_changes"?"Requiere cambios":"Pendiente de revisión"} · intento {x.revision}</li>)}</ul>}
    {next>=270?<p>Secuencia de decisiones revisada. Faltan cinco prácticas y el proyecto final para cualquier aprobación académica real.</p>:current?.status==="submitted"?<p>La entrega está pendiente de revisión independiente. No puedes desbloquear la siguiente fase todavía.</p>:
    <form className={styles.form} action="/api/learn/draft-decision" method="post">
     <h3>{current?.status==="needs_changes"?"Corrección requerida":"Siguiente decisión"}: Nivel {level}, Unidad {unit}, Fase {phase}</h3>
     <p>Usa el caso académico correspondiente a tu ruta, contrasta hechos y alternativas, y explica las consecuencias de la opción elegida.</p>
     {unitPlan&&phaseCase&&<section className={styles.case} aria-label="Caso de decisión en borrador"><h4>{unitPlan.title}</h4><p>{unitPlan.teaching}</p><p>{priorConsequence&&<strong>Herencia de la unidad anterior: {priorConsequence} </strong>}{branchPressure}</p><ul>{phaseCase.alternatives.map(alt=><li key={alt.id}><strong>{alt.id.toUpperCase()}. {alt.action}</strong><p>Beneficio: {alt.benefit} · Costo: {alt.cost} · Riesgo: {alt.risk} · Autorización: {alt.authorization}</p><p>Consecuencia de esta elección: {alt.consequence}</p><p>Evidencia obligatoria: {alt.evidenceRequired}</p></li>)}</ul>{trace&&trace.events.length>0&&<div><h4>Historia aprobada de esta unidad · simulación</h4><ol>{trace.events.map((e,i)=><li key={i}>Fase {e.phase} · {e.choice.toUpperCase()}: {e.consequence}</li>)}</ol><p>Índices simulados de riesgo / capacidad / confianza: {trace.indices.risk} / {trace.indices.capacity} / {trace.indices.trust}. No representan calificaciones ni rasgos personales.</p></div>}<p>Las alternativas requieren defensa y revisión humana independiente; ninguna demuestra por sí sola una competencia.</p></section>}
     <input type="hidden" name="assignment_id" value={assignment.id}/>
     <input type="hidden" name="level" value={level}/><input type="hidden" name="unit" value={unit}/><input type="hidden" name="phase" value={phase}/>
     <Select label="Alternativa seleccionada" name="option_key" defaultValue="" mark="required" options={[{ id: "", label: "Elegir opción" }, { id: "a", label: "A" }, { id: "b", label: "B" }, { id: "c", label: "C" }]} />
     <TextArea label="Razonamiento, datos, riesgos y consecuencias" name="reasoning" maxLength={6000} minLength={220} isRequired rows={8} />
     <TextField label="Referencia verificable de evidencia" name="evidence_reference" maxLength={300} minLength={8} placeholder="ID de evidencia sintética, sin datos de clientes" isRequired />
     <Button type="submit">Enviar decisión para revisión</Button>
    </form>}
   </section>;
  })}
 </main></LocalizedContent>;
}
