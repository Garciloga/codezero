import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import LocalizedContent from "../components/localization/server";
import SituationSimulatorPlayer from "../components/situation-simulator-player";
import {translatedMetadata} from "../../lib/localization/metadata";
import {localeContext,serverTranslator} from "../../lib/localization/server";
import {PREVIEW_FEEDBACK_LABEL,previewFeedbackHref} from "../../lib/preview-feedback";
import {workspaceUser} from "../../lib/workspace-server";
import {SIMULATOR_COPY,SIMULATOR_SCENARIOS,situationSimulatorEnabled} from "../../lib/situation-simulator";

export async function generateMetadata(){return translatedMetadata({title:"Simulador de situaciones",robots:{index:false,follow:false}});}
export default async function SimulatorPage(){
 if(!situationSimulatorEnabled())notFound();
 const session=await workspaceUser();if(!session)redirect("/login");
 const [t,{locale}]=await Promise.all([serverTranslator(),localeContext()]);
 const report={label:t(PREVIEW_FEEDBACK_LABEL),hrefs:Object.fromEntries(SIMULATOR_SCENARIOS.map(s=>[s.key,previewFeedbackHref("simulator",s.key,locale)]))};
 const scenarios=SIMULATOR_SCENARIOS.map(s=>({...s,title:t(s.title),role:t(s.role),context:t(s.context),steps:s.steps.map(step=>({prompt:t(step.prompt),options:step.options.map(option=>({...option,text:t(option.text),feedback:t(option.feedback)}))}))}));
 const {bands,...rest}=SIMULATOR_COPY;
 const copy={...Object.fromEntries(Object.entries(rest).map(([k,v])=>[k,t(v)])) as {[K in keyof typeof rest]:string},bands:Object.fromEntries(Object.entries(bands).map(([k,v])=>[k,t(v)])) as {[K in keyof typeof bands]:string}};
 return <main className="wrap gx-page gx-simulator" data-experience="simulador"><LocalizedContent><header className="gx-heading"><p className="gx-eyebrow">EMPRESA DE PRÁCTICA</p><h1>Simulador de situaciones</h1></header><p>Practica decisiones de trabajo en situaciones realistas y recibe retroalimentación inmediata sobre cada elección.</p><p className="muted">Práctica guiada con situaciones ficticias. No usa IA, no guarda tus respuestas y no es una evaluación ni una certificación.</p></LocalizedContent>
  <SituationSimulatorPlayer scenarios={scenarios} copy={copy} report={report}/>
  <LocalizedContent><p><Link className="btn secondary" href="/practicar">Volver a practicar</Link></p></LocalizedContent></main>;
}

