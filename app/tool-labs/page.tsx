import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import LocalizedContent from "../components/localization/server";
import ToolLabPlayer from "../components/tool-lab-player";
import {translatedMetadata} from "../../lib/localization/metadata";
import {localeContext,serverTranslator} from "../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../lib/localization/shared";
import {workspaceUser} from "../../lib/workspace-server";
import {TOOL_LABS_COPY,toolLabsEnabled} from "../../lib/tool-labs";
import {TOOL_LAB_ENTRIES,summarizeProgress,type ProgressRow} from "../../lib/activity-attempts";
import {isUuid} from "../../lib/workspace-sandbox";
import {PREVIEW_FEEDBACK_LABEL,previewFeedbackHref} from "../../lib/preview-feedback";

const fill=(template:string,...values:(string|number)[])=>template.replace(/\{(\d+)\}/g,(token,i)=>String(values[Number(i)]??token));
export async function generateMetadata(){return translatedMetadata({title:"Laboratorios de herramientas",robots:{index:false,follow:false}});}
export default async function ToolLabsPage({searchParams}:{searchParams:Promise<{organization_id?:string}>}){
 if(!toolLabsEnabled())notFound();
 const session=await workspaceUser();if(!session)redirect("/login");
 const q=await searchParams,org=isUuid(q.organization_id)?q.organization_id:null;
 if(org){const {data:m}=await session.supabase.from("organization_memberships").select("user_id").eq("organization_id",org).eq("user_id",session.user.id).eq("active",true).maybeSingle();if(!m)notFound();}
 const [t,{locale},progress]=await Promise.all([serverTranslator(),localeContext(),
  session.supabase.from("activity_progress_v1").select("activity_key,attempts,best_correct,total,mastered,last_at").eq("user_id",session.user.id).eq("activity_kind","tool_lab").then(r=>r.error?null:(r.data??[]) as ProgressRow[])]);
 const mine=new Map((progress??[]).map(r=>[r.activity_key,r])),summary=summarizeProgress(progress??[]);
 const copy=Object.fromEntries(Object.entries(TOOL_LABS_COPY).map(([k,v])=>[k,t(v)])) as {[K in keyof typeof TOOL_LABS_COPY]:string};
 const labs=TOOL_LAB_ENTRIES.map(({lab,level})=>({level,
  lab:{...lab,tool:t(lab.tool),title:t(lab.title),intro:t(lab.intro),columns:lab.columns.map(c=>({...c,label:t(c.label)})),
   tasks:lab.tasks.map(task=>task.kind==="choice"?{...task,prompt:t(task.prompt),explanation:t(task.explanation),options:task.options.map(x=>t(x))}:{...task,prompt:t(task.prompt),explanation:t(task.explanation)})},
  cells:lab.rows.map(row=>row.map((cell,i)=>{const kind=lab.columns[i].kind;return {name:kind==="name",text:typeof cell==="number"?cell.toLocaleString(LANGUAGE_TAGS[locale]):kind==="name"?cell:t(cell)};})),
 }));
 return <main className="wrap"><LocalizedContent><header className="gx-heading"><h1>Laboratorios de herramientas</h1></header><p>Practica con datos de trabajo realistas: hojas de cálculo, CRM, mesa de ayuda, SQL, encuestas, experimentos, salud de cuentas y registros de API.</p><p className="muted">Vista previa con datos ficticios. Tus respuestas se califican en el servidor y se guardan como práctica para medir tu avance; no es una evaluación ni una certificación.</p></LocalizedContent>
  <section className="card" aria-labelledby="lab-progress"><h2 id="lab-progress">{copy.progress}</h2><p>{progress?fill(copy.progressSummary,summary.mastered,summary.labs,summary.attempts):copy.saveFailed}</p></section>
  {(["basic","advanced"] as const).map(level=><section key={level} aria-labelledby={`labs-${level}`}><h2 id={`labs-${level}`}>{level==="basic"?copy.basic:copy.advanced}</h2>
   {labs.filter(x=>x.level===level).map(x=>{const p=mine.get(x.lab.key);return <ToolLabPlayer key={x.lab.key} lab={x.lab} cells={x.cells} copy={copy} organizationId={org}
    progress={p?{attempts:p.attempts,best:p.best_correct,total:p.total,mastered:p.mastered}:null} report={{label:t(PREVIEW_FEEDBACK_LABEL),href:previewFeedbackHref("tool-labs",x.lab.key,locale)}}/>;})}</section>)}
  <LocalizedContent><p><Link className="btn secondary" href="/role-skills">Formación por puesto</Link> <Link className="btn secondary" href="/modules">Volver a módulos</Link></p></LocalizedContent></main>;
}
