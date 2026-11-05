"use client";

import { useCallback, useEffect, useState } from "react";
import NaraVideoExport from "./nara-video-export";

type Idea = {
  id:string;
  topic:"decisions"|"teams"|"growth"|"talent";
  channel:"linkedin"|"facebook"|"instagram"|"tiktok";
  provider:"buffer"|"metricool";
  accountId:string;
  accountIdentity:string;
  locale:"es"|"en";
  format:"text"|"media_script";
  text:string;
  reason:string;
  textOnlyEligible:boolean;
  requiresExternalReconciliation:true;
  staticImage:{statement:string;question:string;path:string};
  verticalVideoScenes:{statement:string;question:string;path:string};
  imageReady:boolean;
  videoReady:false;
};
type SavedWeeklyIdea = {
  slot:number;topic:Idea["topic"];channel:Idea["channel"];
  provider:Idea["provider"];locale:Idea["locale"];
  content_text:string;format:Idea["format"];created_at:string;
};
type Plan = {
  generatedAt:string;
  currentWeek:string;
  savedWeeklyIdeas:SavedWeeklyIdea[];
  nextWeek:string;
  preparedNextWeekIdeas:SavedWeeklyIdea[];
  source:"deterministic_templates";
  externalCoverageComplete:false;
  metricsAvailable:boolean;
  autonomousDispatchAllowed:false;
  configuredTargets:number;
  activePublisher:"chatgpt"|"backend";
  bufferPerformanceStatus:"disabled"|"not_configured"|"available"|"partial"|"unavailable";
  liveBufferPostCount:number;
  liveBufferSignals:number;
  published:false;
  ideas:Idea[];
  warnings:string[];
};
const titles:Record<Idea["topic"],string>={
  decisions:"Decisiones y consecuencias",teams:"Aprendizaje en equipo",
  growth:"Crecimiento profesional",talent:"Conversaciones sobre talento"
};

export default function NaraEditorialIdeas() {
  const [plan,setPlan]=useState<Plan|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try {
      const result=await fetch("/api/admin/nara-editorial",{
        cache:"no-store",credentials:"same-origin"
      });
      if(!result.ok)throw Error(result.status===429
        ?"Se alcanzó el límite temporal de consultas editoriales."
        :"No fue posible consultar la propuesta editorial.");
      setPlan(await result.json() as Plan);
    }catch(err){setError(err instanceof Error?err.message:"Error editorial");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);

  return <section className="card" aria-label="Inteligencia editorial de Nara" style={{marginBottom:16}}>
    <h2>Nara · Inteligencia editorial</h2>
    <p className="muted">
      Propuestas bilingües sin gastos de IA. Nara alterna temas y solo prioriza
      por rendimiento cuando existen métricas reales suficientes.
      El autopiloto de ChatGPT sigue gestionando los envíos externos sin aprobación por pieza.
    </p>
    <button type="button" className="btn secondary" disabled={loading}
      onClick={()=>void load()}>{loading?"Analizando…":"Actualizar propuestas"}</button>
    {error&&<p role="alert">{error}</p>}
    {!loading&&!error&&plan&&<>
      <p className="muted">
        {plan.metricsAvailable
          ?"Hay muestras verificadas utilizadas en la selección de temas."
          :"Todavía no hay métricas verificadas suficientes; se utiliza rotación de temas."}
        {" "}Ideas: {plan.ideas.length}. Ninguna propuesta se ha enviado o programado desde este panel.
      </p>
      <p className="muted">
        Ejecutor autorizado de publicaciones: {plan.activePublisher==="chatgpt"
          ?"autopiloto de ChatGPT":"backend de Garciloga"}.
        La creación de ideas no envía contenido automáticamente.
      </p>
      <p className="muted">
        Métricas de Buffer: {plan.bufferPerformanceStatus==="disabled"
          ?"lectura directa desactivada"
          :plan.bufferPerformanceStatus==="not_configured"
            ?"sin credencial/cuenta autorizada en servidor"
            :plan.bufferPerformanceStatus==="unavailable"
              ?"consulta remota no disponible"
              :plan.bufferPerformanceStatus==="partial"
                ?"consulta parcial: no usar como inventario completo"
                :"consulta realizada"}.
        {" "}Posts consultados: {plan.liveBufferPostCount}.
        {" "}Muestras atribuibles a contenidos de Nara: {plan.liveBufferSignals}.
      </p>
      {plan.configuredTargets===0&&<p role="status" className="muted">
        Primero deben configurarse destinos de redes autorizados en el servidor.
        No se inventarán cuentas ni se usarán credenciales del navegador.
      </p>}
      {plan.preparedNextWeekIdeas.length>0&&<details style={{marginBottom:16}}>
        <summary style={{cursor:"pointer",fontWeight:700}}>
          Campaña próxima semana · {plan.nextWeek} · {plan.preparedNextWeekIdeas.length} conceptos
        </summary>
        <p className="muted">Ideas preparadas por Nara. Los borradores internos, si se generan,
          no envían contenido a Buffer ni a Metricool; la publicación requiere el ejecutor
          autorizado y la conciliación de la agenda externa.</p>
        <ol style={{paddingLeft:20}}>
          {plan.preparedNextWeekIdeas.map(idea=><li key={idea.slot}
            style={{marginBottom:14}}>
            <strong>{titles[idea.topic]} · {idea.channel.toUpperCase()} · {idea.locale.toUpperCase()}</strong>
            <div style={{whiteSpace:"pre-wrap",marginTop:5}}>{idea.content_text}</div>
          </li>)}
        </ol>
      </details>}
      {plan.savedWeeklyIdeas.length>0&&<details style={{marginBottom:16}}>
        <summary style={{cursor:"pointer",fontWeight:700}}>
          Plan semanal generado por Nara · {plan.currentWeek} ·
          {" "}{plan.savedWeeklyIdeas.length} ideas guardadas
        </summary>
        <p className="muted">Son conceptos preparados automáticamente; no están programados ni publicados.</p>
        <ol style={{paddingLeft:20}}>
          {plan.savedWeeklyIdeas.map(idea=><li key={idea.slot} style={{marginBottom:14}}>
            <strong>{titles[idea.topic]} · {idea.channel.toUpperCase()} · {idea.locale.toUpperCase()}</strong>
            <div style={{whiteSpace:"pre-wrap",marginTop:5}}>{idea.content_text}</div>
          </li>)}
        </ol>
      </details>}
      <div className="grid"
        style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,280px),1fr))",gap:12}}>
        {plan.ideas.map(idea=><article key={idea.id} className="card"
          style={{overflowWrap:"anywhere"}}>
          <h3>{titles[idea.topic]}</h3>
          <p className="muted">{idea.channel.toUpperCase()} · {idea.locale.toUpperCase()} · {idea.provider}</p>
          <p className="muted">{idea.textOnlyEligible
            ?"Idea de texto orgánico con imagen opcional de la marca."
            :"Guion editorial con imagen estática de la marca; no es un video ni una publicación enviada."}</p>
          {idea.imageReady&&<div style={{marginBottom:12}}>
            <a href={idea.staticImage.statement} target="_blank" rel="noopener noreferrer"
              title="Abrir imagen original de Garciloga">
              <img src={idea.staticImage.statement} alt={`Imagen de Garciloga: ${titles[idea.topic]} (${idea.locale})`}
                loading="lazy" style={{width:"100%",height:"auto",borderRadius:16,display:"block"}}
              />
            </a>
            <div style={{display:"flex",gap:12,flexWrap:"wrap",marginTop:10}}>
              <a href={idea.staticImage.statement} target="_blank" rel="noopener noreferrer">Imagen principal</a>
              <a href={idea.staticImage.question} target="_blank" rel="noopener noreferrer">Variante pregunta</a>
              <a href={idea.staticImage.path} target="_blank" rel="noopener noreferrer">Variante caminos</a>
            </div>
            <p className="muted">Imagen generada gratuitamente por Garciloga. Para publicarla, el proveedor debe aceptar un archivo o URL multimedia válida.</p>
          </div>}
          <div style={{whiteSpace:"pre-wrap",padding:12,borderRadius:12,
            background:"var(--surface-secondary,rgba(100,100,100,.08))"}}>
            {idea.text}
          </div>
          {(idea.channel==="instagram"||idea.channel==="tiktok")&&
            <NaraVideoExport scenes={idea.verticalVideoScenes}
              topic={idea.topic} locale={idea.locale}/>}
          <p className="muted">{idea.reason}</p>
        </article>)}
      </div>
      <p className="muted">
        Estas ideas son un insumo editorial, no reservas de espacio en las redes.
        Antes de cualquier envío, Nara debe verificar la programación existente
        en Buffer y Metricool para evitar duplicados.
      </p>
    </>}
  </section>;
}
