import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import LocalizedContent from "../components/localization/server";
import ToolLabPlayer from "../components/tool-lab-player";
import {translatedMetadata} from "../../lib/localization/metadata";
import {localeContext,serverTranslator} from "../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../lib/localization/shared";
import {workspaceUser} from "../../lib/workspace-server";
import {TOOL_LABS,TOOL_LABS_COPY,toolLabsEnabled} from "../../lib/tool-labs";
import {PREVIEW_FEEDBACK_LABEL,previewFeedbackHref} from "../../lib/preview-feedback";

export async function generateMetadata(){return translatedMetadata({title:"Laboratorios de herramientas",robots:{index:false,follow:false}});}
export default async function ToolLabsPage(){
 if(!toolLabsEnabled())notFound();
 const session=await workspaceUser();if(!session)redirect("/login");
 const [t,{locale}]=await Promise.all([serverTranslator(),localeContext()]);
 const copy=Object.fromEntries(Object.entries(TOOL_LABS_COPY).map(([k,v])=>[k,t(v)])) as {[K in keyof typeof TOOL_LABS_COPY]:string};
 const labs=TOOL_LABS.map(lab=>({
  lab:{...lab,tool:t(lab.tool),title:t(lab.title),intro:t(lab.intro),columns:lab.columns.map(c=>({...c,label:t(c.label)})),
   tasks:lab.tasks.map(task=>task.kind==="choice"?{...task,prompt:t(task.prompt),explanation:t(task.explanation),options:task.options.map(x=>t(x))}:{...task,prompt:t(task.prompt),explanation:t(task.explanation)})},
  cells:lab.rows.map(row=>row.map((cell,i)=>{const kind=lab.columns[i].kind;return {name:kind==="name",text:typeof cell==="number"?cell.toLocaleString(LANGUAGE_TAGS[locale]):kind==="name"?cell:t(cell)};})),
 }));
 return <main className="wrap"><LocalizedContent><h1>Laboratorios de herramientas</h1><p>Practica con datos de trabajo realistas en hojas de cálculo, CRM y mesa de ayuda.</p><p className="muted">Vista previa con datos ficticios. Tus respuestas se comprueban en tu navegador y no se guardan; no es una evaluación ni una certificación.</p></LocalizedContent>
  {labs.map(x=><ToolLabPlayer key={x.lab.key} lab={x.lab} cells={x.cells} copy={copy} report={{label:t(PREVIEW_FEEDBACK_LABEL),href:previewFeedbackHref("tool-labs",x.lab.key,locale)}}/>)}
  <LocalizedContent><p><Link className="btn secondary" href="/modules">Volver a módulos</Link></p></LocalizedContent></main>;
}
