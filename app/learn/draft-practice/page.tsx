import {notFound,redirect} from "next/navigation";
import Link from "next/link";
import DraftAutosave from "../../components/draft-autosave";
import LocalizedContent from "../../components/localization/server";
import {workspaceUser} from "../../../lib/workspace-server";
import {draftCoursesActive} from "../../../lib/draft-course-assignment-policy";
import {localeContext} from "../../../lib/localization/server";
import {buttonClass} from "../../ui";
import styles from "../draft-workspace.module.css";
import { Button, TextArea, TextField } from "../../ui";
export const dynamic="force-dynamic";
export const metadata={title:"Prácticas de cursos en borrador · Garciloga",robots:{index:false,follow:false}};
type Assignment={id:string;course_key:string;competency:string;emphasis:string};
type Reading={principle:string;workedCase:string;quantitativeReasoning:string;procedure:string;misconception:string};
type Practice={id:string;title:string;task?:string;demand?:string;required:string[];minWords:number};
type UnitText={title:string;reading:Reading;practices:Practice[]};
type Unit=UnitText&{course_key:string;version:string;unit_id:string;level_number:number;position:number;translations?:Record<string,UnitText>};
// Practice IDs and minimum words always come from the Spanish source; only learner-facing text is localized.
function localized(unit:Unit,locale:string):Unit{
 const t=unit.translations?.[locale];if(!t)return unit;
 return {...unit,title:t.title,reading:t.reading,practices:unit.practices.map(p=>{const tp=t.practices.find(x=>x.id===p.id);return tp?{...p,title:tp.title,task:tp.task,required:tp.required}:p;})};
}
type Submission={assignment_id:string;unit_id:string;practice_id:string;status:string;revision:number};
type Review={assignment_id:string;unit_id:string;attempt:number;unit_status:string;score_100:number;minimum_100:number;feedback:string};
const statusLabel:Record<string,string>={submitted:"Pendiente de revisión",approved:"Aprobada",needs_changes:"Requiere cambios"};
// Server-rendered only: reads go through RLS, so learners see published content solely for their own assignments.
export default async function DraftPractice({searchParams}:{searchParams:Promise<{submitted?:string}>}){
 if(!draftCoursesActive())notFound();
 const ctx=await workspaceUser();if(!ctx)redirect("/login");
 const query=await searchParams;
 const {locale}=await localeContext();
 const [a,u,s,r]=await Promise.all([
  ctx.supabase.from("organization_course_assignment_drafts").select("id,course_key,competency,emphasis").eq("user_id",ctx.user.id).eq("status","draft"),
  ctx.supabase.from("draft_course_units").select("course_key,version,unit_id,level_number,position,title,reading,practices,translations").order("level_number").order("position"),
  ctx.supabase.from("organization_course_practice_drafts").select("assignment_id,unit_id,practice_id,status,revision").eq("user_id",ctx.user.id),
  ctx.supabase.from("organization_course_unit_reviews_drafts").select("assignment_id,unit_id,attempt,unit_status,score_100,minimum_100,feedback").order("attempt")
 ]);
 if(a.error||u.error||s.error||r.error)return <LocalizedContent><main className={`wrap ${styles.page}`}><header className="gx-heading"><h1>Prácticas en borrador</h1></header><p className={styles.notice}>La base de pruebas no está preparada para cargar tus prácticas.</p></main></LocalizedContent>;
 const assignments=(a.data??[]) as Assignment[],units=((u.data??[]) as Unit[]).map(x=>localized(x,locale)),subs=(s.data??[]) as Submission[],reviews=(r.data??[]) as Review[];
 return <LocalizedContent><main className={`wrap ${styles.page}`}>
  <header className={styles.header}><div className="gx-heading"><p className="gx-eyebrow">Borrador · revisión humana</p><h1>Prácticas por unidad</h1>
   <p>Cada unidad tiene cinco prácticas escritas. Una persona responsable distinta de ti revisa la unidad completa con una rúbrica; la siguiente unidad se abre solo después de su aprobación. No genera certificados ni modifica tu progreso publicado.</p></div>
   <Link className={buttonClass({variant:'secondary'})} href="/learn/draft-progress">Decisiones en borrador</Link></header>
  {query.submitted&&<p className={styles.notice} role="status">Práctica enviada. Cuando completes las cinco, tu responsable podrá revisar la unidad.</p>}
  {assignments.length===0&&<section className={styles.panel}><p className={styles.notice}>No tienes cursos asignados. Un responsable autorizado puede asignarte uno desde tu ficha de empresa.</p></section>}
  {assignments.map(assignment=>{
   const courseUnits=units.filter(x=>x.course_key===assignment.course_key);
   if(!courseUnits.length)return <section className={styles.panel} key={assignment.id}><h2>{assignment.course_key.replaceAll("_"," ")}</h2><p>Este curso todavía no está publicado para práctica.</p></section>;
   const approved=new Set(reviews.filter(x=>x.assignment_id===assignment.id&&x.unit_status==="approved").map(x=>x.unit_id));
   const current=courseUnits.find(x=>!approved.has(x.unit_id));
   const done=courseUnits.filter(x=>approved.has(x.unit_id)).length;
   const mine=subs.filter(x=>x.assignment_id===assignment.id&&x.unit_id===current?.unit_id);
   const lastReview=reviews.filter(x=>x.assignment_id===assignment.id&&x.unit_id===current?.unit_id).at(-1);
   return <section className={styles.panel} key={assignment.id}>
    <h2>{assignment.course_key.replaceAll("_"," ")}</h2>
    <p>Unidades aprobadas: {done}/{courseUnits.length}</p>
    {!current?<p>Has completado todas las unidades revisadas de este borrador.</p>:<>
     <h3>Nivel {current.level_number} · Unidad {current.position}: {current.title}</h3>
     {lastReview?.unit_status==="needs_changes"&&<div className={styles.review} role="note"><p><b>Revisión {lastReview.attempt}: requiere cambios</b> ({lastReview.score_100}/{lastReview.minimum_100} mínimo)</p><p>{lastReview.feedback}</p></div>}
     <details className={styles.reading} open><summary>Lectura de la unidad</summary>
      <p>{current.reading.principle}</p><p>{current.reading.workedCase}</p><p>{current.reading.quantitativeReasoning}</p>
      <p>{current.reading.procedure}</p><p><b>Error frecuente:</b> {current.reading.misconception}</p>
     </details>
     {current.practices.map(practice=>{
      const sub=mine.find(x=>x.practice_id===practice.id);
      const editable=!sub||sub.status==="needs_changes";
      return <article className={styles.practice} key={practice.id}>
       <h4>{practice.title}</h4><p>{practice.task??practice.demand}</p>
       <p>Debe incluir: {practice.required.join(" · ")}. Mínimo {practice.minWords} palabras.</p>
       {sub&&<p>Estado: {statusLabel[sub.status]??sub.status} · intento {sub.revision}</p>}
       {editable&&<form className={styles.form} action="/api/learn/draft-practice" method="post">
        <input type="hidden" name="assignment_id" value={assignment.id}/><input type="hidden" name="practice_id" value={practice.id}/>
        <TextArea label="Tu respuesta" name="answer" maxLength={12000} minLength={400} isRequired rows={10} /><DraftAutosave userId={ctx.user.id} draftId={assignment.id+":"+practice.id} field="answer" submitted={false}/>
        <TextField label="Referencia verificable de evidencia" name="evidence_reference" maxLength={300} minLength={8} placeholder="ID de evidencia sintética, sin datos de clientes" isRequired />
        <Button type="submit">{sub?"Reenviar corrección":"Enviar práctica"}</Button>
       </form>}
      </article>;
     })}
    </>}
   </section>;
  })}
 </main></LocalizedContent>;
}
