import "../simulation-immersive.css";
import Link from "next/link";
import {loadSimulationHistory} from '../../lib/simulation-history-server';
import {SIMULATION_GUIDES} from '../../lib/simulation-guide';
import {COMPETENCIES} from '../../lib/competency-matrix';
import {draftCoursesActive} from '../../lib/draft-course-assignment-policy';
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
 const [t,{locale},history]=await Promise.all([serverTranslator(),localeContext(),loadSimulationHistory(session)]);
 const report={label:t(PREVIEW_FEEDBACK_LABEL),hrefs:Object.fromEntries(SIMULATOR_SCENARIOS.map(s=>[s.key,previewFeedbackHref("simulator",s.key,locale)]))};
 const scenarios=SIMULATOR_SCENARIOS.map(s=>({...s,title:t(s.title),role:t(s.role),context:t(s.context),steps:s.steps.map(step=>({prompt:t(step.prompt),options:step.options.map(option=>({...option,text:t(option.text),feedback:t(option.feedback)}))}))}));
 const {bands,...rest}=SIMULATOR_COPY;
 const copy={...Object.fromEntries(Object.entries(rest).map(([k,v])=>[k,t(v)])) as {[K in keyof typeof rest]:string},bands:Object.fromEntries(Object.entries(bands).map(([k,v])=>[k,t(v)])) as {[K in keyof typeof bands]:string}};
 return <main className="wrap gx-page gx-simulator" data-experience="simulador"><LocalizedContent><header className="gx-heading"><p className="gx-eyebrow">EMPRESA DE PRÁCTICA</p><h1>Simulador de situaciones</h1></header><p>Practica decisiones de trabajo en situaciones realistas y recibe retroalimentación inmediata sobre cada elección.</p><p className="muted">Práctica guiada con situaciones ficticias. Al terminar se guardan tus decisiones y el resultado del servidor en tu historial privado de práctica. Los indicadores son hipotéticos; no acreditan competencias ni generan certificados.</p></LocalizedContent>
  <LocalizedContent><section className="card gx-simulation-brief"><h2>Objetivos y criterios del caso</h2><p>La rúbrica asigna de 0 a 3 puntos a cada decisión. El resultado del caso es la suma dividida por el máximo posible; una decisión crítica exige revisión aunque el promedio sea alto. El registro del servidor cuenta decisiones con la mejor alternativa, una medida distinta del resultado ponderado.</p><p>Confianza y riesgo son estimaciones educativas del caso ficticio. No representan impactos medidos en clientes o equipos.</p><details><summary>Objetivos y competencias relacionadas</summary>{SIMULATOR_SCENARIOS.map(s=>{const guide=SIMULATION_GUIDES[s.key];return guide?<article key={s.key}><h3>{t(s.title)}</h3><p>{t(guide.objective)}</p><p>{guide.competencies.map(key=>t(COMPETENCIES[key])).join(' · ')}</p></article>:null;})}<p>Los temas relacionados son una guía editorial; completar el caso no modifica niveles de competencia.</p><Link href="/competencies">Consultar mi matriz de competencias</Link></details>
 {draftCoursesActive()&&<p><Link href="/learn/draft-practice">Abrir prácticas asignadas con revisión humana</Link></p>}</section></LocalizedContent>
  <SituationSimulatorPlayer scenarios={scenarios} copy={copy} report={report}/>
  <LocalizedContent><section id="simulation-history" className="card gx-simulation-history"><h2>Mi historial de simulaciones</h2><p>Últimos 20 registros propios. Las decisiones con la mejor alternativa no equivalen a competencias acreditadas. Recarga para consultar intentos nuevos.</p>{!history.available?<p role="status">No pudimos consultar el historial. La práctica sigue disponible; recarga para reintentar.</p>:history.items.length?<ol>{history.items.map(item=><li key={item.id}><strong>{t(SIMULATOR_SCENARIOS.find(s=>s.key===item.key)!.title)}</strong><p>{item.correct}/{item.total} <span>decisiones con la mejor alternativa</span> · <time dateTime={item.at}>{new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(item.at))}</time></p><small><span>Versión del contenido</span>: {item.version}</small></li>)}</ol>:<p className="gds-empty-inline">Aún no hay intentos guardados.</p>}<form method="get" action="/simulator#simulation-history"><button className="gx-secondary" type="submit">Consultar historial actualizado</button></form></section></LocalizedContent>
  <LocalizedContent><p><Link className="btn secondary" href="/practicar">Volver a practicar</Link></p></LocalizedContent></main>;
}

