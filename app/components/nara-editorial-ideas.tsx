"use client";

import LocalizedClient from "./localization/client";
import { useCallback, useEffect, useState } from "react";
import NaraVideoExport from "./nara-video-export";
import { Button } from "../ui";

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
  phase2Reconciliation:{
    checkedJobs:number;
    checkedExternalPosts:number;
    invalidRows:number;
    observationLimitReached:boolean;
    providerCoverageComplete:false;
    publishingAuthorized:false;
    schedulingAuthorized:false;
    handoverCertified:false;
    source:"chatgpt_connector_attested";
    drafts:Array<{
      jobId:string;channel:string;dueAt:string;
      externalPostsOnAccount:number;
      externallyScheduledSameWeek:number;
      staleObservations:number;
      missingRemoteText:number;
      status:"potential_collision"|"no_match_observed"|"unverified";
      possibleCollisions:Array<{
        provider:"buffer"|"metricool";
        externalPostId:string;
        reason:"same_content"|"nearby_schedule"|"both";
        remoteStatus:string;
      }>;
    }>;
  };
  externalCollisionAudit:{
    warnings:Array<{
      jobId:string;provider:"buffer"|"metricool";externalPostId:string;
      reason:"same_content"|"nearby_schedule"|"both";observedAt:string;
    }>;
    checkedInternalJobs:number;
    checkedExternalObservations:number;
    invalidRows:number;
    supersededObservations:number;
    staleObservations:number;
    observationLimitReached:boolean;
    providerCoverageComplete:false;
    authorizesPublishing:false;
    source:"chatgpt_connector_attested";
  };
  connectorScheduleSummary:{
    observedWeeklyOrganicCap:{
      weeklyLimit:3;
      currentWeek:string;nextWeek:string;
      observedCurrentWeek:number;observedNextWeek:number;
      arithmeticRemainingCurrentWeek:number;
      arithmeticRemainingNextWeek:number;
      currentWeekObservedAtCap:boolean;
      nextWeekObservedAtCap:boolean;
      allSampleRowsFresh:boolean;
      incompleteEvidence:boolean;
      completeProviderInventory:false;
      schedulingAuthorized:false;
      publishingAuthorized:false;
    };
    networks:Array<{
      provider:"buffer"|"metricool";
      channel:"linkedin"|"facebook"|"instagram"|"tiktok";
      accountIdentity:string;
      scheduledCurrentWeek:number;
      scheduledNextWeek:number;
      publishedCurrentWeek:number;
      publishedNextWeek:number;
      failed:number;
      cancelled:number;
      draft:number;
      undated:number;
      stale:number;
      lastObservedAt:string;
    }>;
    checkedRows:number;
    supersededRows:number;
    invalidRows:number;
    observationLimitReached:boolean;
    hasFreshMetricoolObservation:boolean;
    completeCoverage:false;
    authorizesScheduling:false;
    authorizesPublishing:false;
    source:"chatgpt_connector_attested";
  };
  schedulingReadiness:{
    canRequestInternalScheduling:boolean;
    blockerCodes:string[];
    externalPostsDeclared:number|null;
    remainingWeeklySlotsUpperBound:number|null;
    internalSchedulingOnly:true;
    providerPublishAllowed:false;
  };
  bufferPerformanceStatus:"disabled"|"not_configured"|"available"|"partial"|"unavailable";
  liveBufferPostCount:number;
  liveBufferSignals:number;
  published:false;
  ideas:Idea[];
  warnings:string[];
};
const schedulingBlockerLabels:Record<string,string>={
  AUTOSCHEDULING_DISABLED:"Programación autónoma apagada.",
  EDITORIAL_STAGES_DISABLED:"Planificador o generación de borradores apagados.",
  STANDING_POLICY_NOT_ELIGIBLE:"Política de delegación orgánica no autorizada.",
  BUFFER_TARGET_UNVERIFIED:"Destino de LinkedIn en Buffer sin correspondencia verificada.",
  PUBLISHER_HANDOVER_NOT_COMPLETE:"El publicador vigente sigue siendo ChatGPT o el backend no está habilitado.",
  HANDOVER_EVIDENCE_MISSING_OR_EXPIRED:"Falta conciliación vigente y específica para la próxima semana.",
  EXTERNAL_WEEKLY_INVENTORY_UNKNOWN:"El inventario externo semanal no se ha confirmado.",
  ORGANIC_WEEKLY_CAP_REACHED:"Ya se alcanzó el límite de tres publicaciones semanales."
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

  return <LocalizedClient><section className="card" aria-label="Inteligencia editorial de Nara" style={{marginBottom:16}}>
    <h2>Nara · Inteligencia editorial</h2>
    <p className="muted">
      Propuestas bilingües sin gastos de IA. Nara alterna temas y solo prioriza
      por rendimiento cuando existen métricas reales suficientes.
      El autopiloto de ChatGPT sigue gestionando los envíos externos sin aprobación por pieza.
    </p>
    <Button variant="secondary" disabled={loading} onClick={()=>void load()}>{loading?"Analizando…":"Actualizar propuestas"}</Button>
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
      <div className="card" aria-label="Preparación de programación semanal" style={{marginBottom:12}}>
        <h3>Programación interna · próxima semana</h3>
        <p className="muted">
          {plan.schedulingReadiness.canRequestInternalScheduling
            ?"Cumple las condiciones preliminares para solicitar una programación interna. La base de datos vuelve a verificar cuenta, semana y cupos."
            :"La programación interna sigue retenida hasta completar estas condiciones:"}
          {" "}No implica publicación ni traspaso automático del publicador.
        </p>
        {plan.schedulingReadiness.blockerCodes.length>0&&<ul style={{paddingLeft:20}}>
          {plan.schedulingReadiness.blockerCodes.map(code=><li key={code}>
            {schedulingBlockerLabels[code]??"Condición no verificada."}
          </li>)}
        </ul>}
        <p className="muted">
          Publicaciones externas declaradas: {plan.schedulingReadiness.externalPostsDeclared??"sin verificar"}.
          {" "}Cupo superior estimado, sin descontar trabajos internos:
          {" "}{plan.schedulingReadiness.remainingWeeklySlotsUpperBound??"desconocido"}.
        </p>
      </div>
      <div className="card" aria-label="Conciliación por borrador" style={{marginBottom:12}}>
        <h3>Fase 2 · Conciliación por borrador</h3>
        <p className="muted">
          Nara comparó {plan.phase2Reconciliation.checkedJobs} trabajos de la cola con
          {" "}{plan.phase2Reconciliation.checkedExternalPosts} publicaciones externas observadas.
          Los datos provienen de los conectores de ChatGPT, no de lecturas certificadas
          por el backend.
        </p>
        {plan.phase2Reconciliation.drafts.length===0
          ?<p className="muted">No hay borradores comparables; no se infiere agenda libre.</p>
          :<ul style={{paddingLeft:20}}>
            {plan.phase2Reconciliation.drafts.map(d=><li
              key={d.jobId} style={{marginBottom:10}}>
              <strong>{d.channel.toUpperCase()} · borrador {d.jobId.slice(0,8)}</strong>
              {" "}{d.status==="potential_collision"
                ?"· Posible conflicto con publicación externa."
                :d.status==="unverified"
                  ?"· Evidencia externa insuficiente o caducada."
                  :"· Sin coincidencias en la muestra observada (no equivale a estar libre)."}
              {" "}Publicaciones externas observadas en la cuenta: {d.externalPostsOnAccount}.
              {" "}Pendientes externas en la misma semana: {d.externallyScheduledSameWeek}.
              {(d.staleObservations>0||d.missingRemoteText>0)&&
                <span role="status"> Requiere revisión:
                  {" "}{d.staleObservations} observaciones caducadas;
                  {" "}{d.missingRemoteText} sin texto para comparar.</span>}
              {d.possibleCollisions.length>0&&<ul style={{paddingLeft:20}}>
                {d.possibleCollisions.map((hit,i)=><li key={hit.externalPostId+":"+i}>
                  {hit.provider.toUpperCase()} · {hit.externalPostId.slice(0,16)}
                  {" "}({hit.remoteStatus}): {hit.reason==="both"
                    ?"contenido y horario coinciden"
                    :hit.reason==="same_content"?"contenido repetido"
                      :"menos de 30 minutos de separación"}.
                </li>)}
              </ul>}
            </li>)}
          </ul>}
        {(plan.phase2Reconciliation.observationLimitReached||
          plan.phase2Reconciliation.invalidRows>0)&&
          <p role="alert" className="muted">
            La revisión tiene registros incompletos o alcanzó el límite de observaciones.
          </p>}
        <p className="muted">
          <strong>Ningún resultado habilita publicaciones.</strong>
          {" "}No se ha certificado la cobertura completa de Metricool,
          la exclusividad del ejecutor ni una transferencia de control.
          Las publicaciones existentes de ChatGPT permanecen intactas.
        </p>
      </div>
      <div className="card" aria-label="Conciliación de agenda externa" style={{marginBottom:12}}>
        <h3>Conciliación · Buffer y Metricool</h3>
        <p className="muted">
          Se revisaron {plan.externalCollisionAudit.checkedInternalJobs} trabajos internos
          y {plan.externalCollisionAudit.checkedExternalObservations} observaciones externas.
          Son datos informados por conectores de ChatGPT; no certifican cobertura completa.
        </p>
        <div aria-label="Resumen observado por red" style={{marginBottom:12}}>
          <h3>Control orgánico · máximo 3 piezas por semana</h3>
          <p className="muted">
            Totales observados en todas las redes y cuentas de Buffer y Metricool;
            no son cupos autorizados ni inventarios completos.
          </p>
          <p>
            Semana {plan.connectorScheduleSummary.observedWeeklyOrganicCap.currentWeek}:
            {" "}<strong>{plan.connectorScheduleSummary.observedWeeklyOrganicCap.observedCurrentWeek}/3</strong>
            {" "}publicaciones observadas (pendientes o enviadas).
            {" "}Margen aritmético de la muestra:
            {" "}{plan.connectorScheduleSummary.observedWeeklyOrganicCap.arithmeticRemainingCurrentWeek}.
          </p>
          <p>
            Semana {plan.connectorScheduleSummary.observedWeeklyOrganicCap.nextWeek}:
            {" "}<strong>{plan.connectorScheduleSummary.observedWeeklyOrganicCap.observedNextWeek}/3</strong>
            {" "}publicaciones observadas (pendientes o enviadas).
            {" "}Margen aritmético de la muestra:
            {" "}{plan.connectorScheduleSummary.observedWeeklyOrganicCap.arithmeticRemainingNextWeek}.
          </p>
          {(plan.connectorScheduleSummary.observedWeeklyOrganicCap.currentWeekObservedAtCap||
            plan.connectorScheduleSummary.observedWeeklyOrganicCap.nextWeekObservedAtCap)&&
            <p role="status" className="muted">
              El límite semanal aparece alcanzado en al menos una semana de la muestra.
              No agregar publicaciones para esa semana sin conciliar toda la agenda.
            </p>}
          <p className="muted">
            {plan.connectorScheduleSummary.observedWeeklyOrganicCap.incompleteEvidence
              ?"Muestra incompleta, vencida o sin ambas fuentes; el margen no está confirmado."
              :"La muestra está vigente, pero puede omitir publicaciones externas."}
            {" "}Ningún valor habilita programación ni publicación. El autopiloto de
            ChatGPT debe consultar sus inventarios reales antes de actuar.
          </p>
          <strong>Estado informado por canal y semana (CDMX)</strong>
          {plan.connectorScheduleSummary.networks.length===0
            ?<p className="muted">Sin observaciones guardadas de Buffer ni Metricool.
              La ausencia de registros no demuestra que las agendas estén vacías.</p>
            :<ul style={{paddingLeft:20}}>
              {plan.connectorScheduleSummary.networks.map(s=><li
                key={s.provider+":"+s.accountIdentity+":"+s.channel}
                style={{marginBottom:8}}>
                <strong>{s.channel.toUpperCase()} · {s.provider}</strong>
                {" "}· pendientes esta semana: {s.scheduledCurrentWeek}
                {" "}· pendientes próxima semana: {s.scheduledNextWeek}
                {" "}· publicadas informadas esta semana: {s.publishedCurrentWeek}
                {" "}· publicadas informadas próxima semana: {s.publishedNextWeek}
                {(s.stale>0||s.undated>0||s.failed>0)&&
                  <span> · incompletas/caducadas/sin fecha o error:
                    {" "}{s.stale+s.undated+s.failed}</span>}
              </li>)}
            </ul>}
          {plan.connectorScheduleSummary.observationLimitReached&&
            <p role="status" className="muted">
              Límite de observaciones alcanzado; falta revisar más registros.
            </p>}
          {plan.connectorScheduleSummary.invalidRows>0&&
            <p role="status" className="muted">
              Observaciones no interpretables: {plan.connectorScheduleSummary.invalidRows}.
            </p>}
          <p className="muted">
            Las etiquetas PUBLISHED y SENT son observaciones, no recibos de entrega.
            Esta vista no verifica toda la agenda de Metricool ni habilita publicaciones.
          </p>
        </div>
        {plan.externalCollisionAudit.warnings.length>0
          ?<div role="alert">
            <strong>Posibles colisiones: {plan.externalCollisionAudit.warnings.length}</strong>
            <ul style={{paddingLeft:20}}>
              {plan.externalCollisionAudit.warnings.map((w,index)=><li key={w.jobId+":"+w.externalPostId+":"+index}>
                {w.provider.toUpperCase()} · trabajo interno {w.jobId.slice(0,8)}
                {" "}· externo {w.externalPostId.slice(0,16)}
                {" "}· {w.reason==="both"?"texto y horario coincidentes"
                  :w.reason==="same_content"?"contenido repetido":"menos de 30 minutos entre publicaciones"}
              </li>)}
            </ul>
          </div>
          :<p className="muted">
            Sin coincidencias en las observaciones guardadas. Esto NO autoriza programar
            ni demuestra que Buffer o Metricool estén completamente conciliados.
          </p>}
        {plan.externalCollisionAudit.supersededObservations>0&&<p className="muted">
          {plan.externalCollisionAudit.supersededObservations} observaciones históricas
          reemplazadas por el estado más reciente de cada publicación.
        </p>}
        {plan.externalCollisionAudit.staleObservations>0&&<p role="status" className="muted">
          {plan.externalCollisionAudit.staleObservations} observaciones externas tienen
          más de 15 minutos. No se consideran prueba de disponibilidad.
        </p>}
        {plan.externalCollisionAudit.observationLimitReached&&<p role="alert" className="muted">
          Se alcanzó el límite de 100 observaciones consultadas.
          La agenda externa puede estar incompleta y requiere conciliación adicional.
        </p>}
        {plan.externalCollisionAudit.invalidRows>0&&<p role="status" className="muted">
          Observaciones o trabajos no comparables: {plan.externalCollisionAudit.invalidRows}.
          Se requiere revisión adicional.
        </p>}
      </div>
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
  </section></LocalizedClient>;
}
