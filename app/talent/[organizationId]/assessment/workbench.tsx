"use client";
import {useState} from "react";
import {report,preliminary,type Rubric,type Review,type Observation} from "../../../../lib/talent/assessment/domain.ts";
import type {dossier} from "../../../../lib/talent/assessment/server";
import "./assessment.css";

type Room=Awaited<ReturnType<typeof dossier>>;
type Run={id:string;application_id:string;rubric_id:string;created_at:string};
type Props={org:string;role:string;templates:Rubric[];applications:{id:string;name:string;vacancy_id:string}[];
  runs:Run[];rubrics:{id:string;program:string;version:string}[]};
const errors:Record<string,string>={
  TALENT_VERSION_CONFLICT:"Otra persona guardó una versión o esa versión ya existe. Recarga el expediente antes de guardar.",
  TALENT_FORBIDDEN:"No tienes permiso para esta acción o falta el consentimiento para compartir.",
  TALENT_INVALID_INPUT:"Revisa los datos. Cada nota requiere una respuesta o evidencia y una justificación.",
  TALENT_DISABLED:"El módulo está deshabilitado.",TALENT_NOT_FOUND:"El registro ya no está disponible."};
const empty=(rubric:Rubric):Review=>({...preliminary(rubric,rubric.criteria.map(c=>({
    criterionId:c.id,response:"",notes:"",justification:"",score:null,evidenceIds:[],answerIndex:null}))),recommendation:""});
const pct=(n:number)=>Math.round(n*100)+"%";
const score=(n:number|null)=>n===null?"Sin observar":n.toFixed(2)+" / 4";
export default function Workbench({org,role,templates,applications,runs:initialRuns,rubrics}:Props) {
  const api="/api/talent/"+org+"/assessment", staff=["owner","recruiter"].includes(role);
  const [app,setApp]=useState(applications[0]?.id??"");
  const [program,setProgram]=useState(templates[0].program);
  const [runs,setRuns]=useState(initialRuns),[run,setRun]=useState(initialRuns[0]?.id??"");
  const [room,setRoom]=useState<Room|null>(null),[draft,setDraft]=useState<Review|null>(null);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("Selecciona un expediente para comenzar.");
  const [date,setDate]=useState(""),[duration,setDuration]=useState(45);
  const [file,setFile]=useState<File|null>(null),[share,setShare]=useState(false);
  const [vote,setVote]=useState("hold"),[rationale,setRationale]=useState("");
  const [compareIds,setCompareIds]=useState<string[]>([]),[comparison,setComparison]=useState<(ReturnType<typeof report>&{applicationId:string})[]>([]);
  const [editableRubric,setEditableRubric]=useState<Rubric|null>(null),[customRubric,setCustomRubric]=useState(rubrics[0]?.id??"");
  const [history,setHistory]=useState<number|null>(null);
  const [editVersion,setEditVersion]=useState(0);
  async function request<T>(path:string,body?:unknown):Promise<T> {
    const response=await fetch(api+path,{method:body?"POST":"GET",cache:"no-store",
      ...(body instanceof FormData?{body}:body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
    const data=await response.json();
    if(!response.ok) throw new Error(errors[data.error]??"No se pudo completar la acción.");
    return data as T;
  }
  async function task(fn:()=>Promise<void>) {
    setBusy(true);setMessage("");
    try {await fn();} catch(e){setMessage(e instanceof Error?e.message:"No se pudo completar la acción.");}
    finally{setBusy(false);}
  }
  async function load(id:string,preserveDraft=false) {
    const r=await request<Room>("?run="+encodeURIComponent(id));
    const saved=r.revisions[0]?.review as Review|undefined;
    const initial=empty(r.rubric);
    setRun(id);setRoom(r);
    if(!preserveDraft){
      setDraft(saved?{...saved,observations:initial.observations.map(o=>saved.observations.find(s=>s.criterionId===o.criterionId)??o)}:initial);
      setHistory(null);setEditVersion(r.revisions[0]?.version??0);
    }
    setMessage("Expediente cargado. Los cambios solo se conservan al guardar.");
  }
  function change(id:string,patch:Partial<Observation>) {
    setDraft(prev=>prev?{...prev,observations:prev.observations.map(o=>o.criterionId===id?{...o,...patch}:o)}:prev);
  }
  async function create(existing=false) {
    const data=await request<{id:string}>("",existing?{action:"start_version",applicationId:app,rubricId:customRubric}:
      {action:"start",applicationId:app,program});
    setRuns(prev=>[{id:data.id,application_id:app,rubric_id:customRubric,created_at:new Date().toISOString()},...prev]);
    await load(data.id);
  }
  async function save(status:Review["status"]) {
    if(!room||!draft)return;
    await request("",{action:"save",runId:room.run.id,expectedVersion:editVersion,review:{...draft,status}});
    await load(room.run.id);setMessage(status==="human_validated"?"Validación humana guardada.":"Borrador preliminar guardado.");
  }
  async function downloadExport() {
    if(!room)return;
    const selected=history===null?room.revisions[0]:room.revisions.find(r=>r.version===history);
    if(!selected)return;
    const data=await request("",{action:"export",runId:room.run.id,revisionId:selected.id});
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="talent-assessment.json";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);setMessage("Exportación autorizada y registrada para el cliente de la vacante.");
  }
  const displayed=room && (history===null?room.revisions[0]:room.revisions.find(r=>r.version===history));
  const result=room&&displayed?report(room.rubric,displayed.review as Review):null;
  return <main className="t05">
    <header><p className="t05-eyebrow">GARCILOGA TALENT</p><h1>Interview OS</h1>
      <p>Entrevistas estructuradas y Talent Evidence Room</p>
      <p>Las propuestas automáticas son preliminares. Una persona valida la evidencia y las recomendaciones siempre se pueden revisar.</p></header>
    <p role="status" aria-live="polite" className="t05-status">{busy?"Procesando…":message}</p>
    <fieldset disabled={busy} className="t05-controls"><legend>Abrir o crear evaluación</legend>
      <label>Postulación<select value={app} onChange={e=>setApp(e.target.value)}>{applications.map(a=><option key={a.id} value={a.id}>{a.name} · {a.id.slice(0,8)}</option>)}</select></label>
      <label>Programa oficial<select value={program} onChange={e=>setProgram(e.target.value)}>{templates.map(t=><option key={t.program} value={t.program}>{t.title}</option>)}</select></label>
      <button disabled={!app||!staff} onClick={()=>task(()=>create())}>Crear con plantilla oficial</button>
      <label>Rúbrica publicada<select value={customRubric} onChange={e=>setCustomRubric(e.target.value)}><option value="">Seleccionar</option>{rubrics.map(r=><option key={r.id} value={r.id}>{r.program} · {r.version}</option>)}</select></label>
      <button disabled={!app||!customRubric} onClick={()=>task(()=>create(true))}>Usar esta versión</button>
      <label>Expediente<select value={run} onChange={e=>setRun(e.target.value)}><option value="">Seleccionar</option>{runs.map(r=><option key={r.id} value={r.id}>{applications.find(a=>a.id===r.application_id)?.name??r.application_id} · {r.id.slice(0,8)}</option>)}</select></label>
      <button disabled={!run} onClick={()=>task(()=>load(run))}>Cargar expediente</button>
      <small>Se muestran las 100 postulaciones y expedientes más recientes con acceso.</small>
    </fieldset>
    {room&&draft?<><section aria-labelledby="t05-room-title"><h2 id="t05-room-title">{room.candidate.full_name} · {room.rubric.title}</h2>
      <p>Rúbrica {room.rubric.version} · Última evaluación v{room.revisions[0]?.version??0} · Revisión editorial de la fuente: pendiente</p>
      <p>Una puntuación requiere justificación y respuesta o documento. Usa «Sin observar» cuando falte evidencia.</p>
      <fieldset disabled={busy} className="t05-editor"><legend>Guía y registro de entrevista</legend>
        {room.rubric.criteria.map((c,index)=>{
          const o=draft.observations.find(x=>x.criterionId===c.id)??{criterionId:c.id,response:"",notes:"",justification:"",score:null,evidenceIds:[],answerIndex:null};
          return <details key={c.id} open={index===0}><summary>{c.title} · {c.complexity} · Peso {c.weight}</summary>
            <p>{c.question}</p><p><strong>Observable:</strong> {c.observable}</p><p>Competencias: {c.competencies.join(", ")}</p>
            {c.knowledgeCheck?<label>Comprobación de conocimientos: {c.knowledgeCheck.prompt}<select value={o.answerIndex??""}
              onChange={e=>change(c.id,{answerIndex:e.target.value?Number(e.target.value):null})}><option value="">Sin responder</option>
              {c.knowledgeCheck.options.map((option,i)=><option key={i} value={i}>{option}</option>)}</select></label>:null}
            <ol>{c.anchors.map((a,i)=><li key={i}>{a}</li>)}</ol>
            <label>Respuesta<textarea aria-label="Respuesta" value={o.response} maxLength={12000} onChange={e=>change(c.id,{response:e.target.value})}/></label>
            <label>Notas internas<textarea aria-label="Notas internas" value={o.notes} maxLength={12000} onChange={e=>change(c.id,{notes:e.target.value})}/></label>
            <label>Justificación observable<textarea aria-label="Justificación observable" value={o.justification} maxLength={12000} onChange={e=>change(c.id,{justification:e.target.value})}/></label>
            <label>Puntuación<select aria-label="Puntuación" value={o.score??""} onChange={e=>change(c.id,{score:e.target.value?Number(e.target.value):null})}><option value="">Sin observar</option>{[1,2,3,4].map(s=><option key={s} value={s}>{s}</option>)}</select></label>
            <fieldset><legend>Vincular evidencias</legend>{room.documents.length?room.documents.map(d=><label key={d.id} className="t05-check">
              <input type="checkbox" checked={o.evidenceIds.includes(d.id)} onChange={e=>change(c.id,{evidenceIds:e.target.checked?[...o.evidenceIds,d.id]:o.evidenceIds.filter(id=>id!==d.id)})}/>{d.name}</label>):<p>Aún no hay documentos. Puedes registrar la respuesta como evidencia.</p>}</fieldset>
            <small>Fuente: {c.source.path} · {c.source.key} · nivel {c.level}</small>
          </details>;
        })}
        <label>Recomendación revisable<textarea aria-label="Recomendación revisable" value={draft.recommendation} maxLength={4000} onChange={e=>setDraft({...draft,recommendation:e.target.value})}/></label>
        <div className="t05-actions"><button onClick={()=>task(()=>save("preliminary"))}>Guardar preliminar</button>
          <button onClick={()=>task(()=>save("human_validated"))}>Validar como persona evaluadora</button></div>
      </fieldset>
    </section>
    <section><h2>Expediente y resultados</h2>
      <label>Versión consultada<select value={history??""} onChange={e=>setHistory(e.target.value?Number(e.target.value):null)}><option value="">Última versión</option>
        {room.revisions.map(r=><option key={r.id} value={r.version}>v{r.version} · {r.review.status} · {r.created_at}</option>)}</select></label>
      {result?<><p>{result.status==="human_validated"?"Validado por persona evaluadora":"Preliminar, pendiente de validación humana"} · {score(result.score)} · Cobertura {pct(result.coverage)}</p>
        <p>Calificación automática preliminar de conocimientos: {result.automaticPreliminary.score===null?"Sin respuestas":result.automaticPreliminary.score.toFixed(1)+" / 100"} · Cobertura {pct(result.automaticPreliminary.coverage)}. No valida habilidades observables.</p>
        <div className="t05-table" tabIndex={0} role="region" aria-label="Resultados por competencia"><table><thead><tr><th>Competencia</th><th>Resultado</th><th>Cobertura</th></tr></thead>
          <tbody>{result.competencies.map(c=><tr key={c.competency}><th scope="row">{c.competency}</th><td>{score(c.score)}</td><td>{pct(c.coverage)}</td></tr>)}</tbody></table></div>
        <p><strong>Fortalezas:</strong> {result.strengths.map(id=>room.rubric.criteria.find(c=>c.id===id)?.title).join("; ")||"Sin evidencia suficiente"}</p>
        <p><strong>Brechas observadas:</strong> {result.gaps.map(id=>room.rubric.criteria.find(c=>c.id===id)?.title).join("; ")||"Ninguna registrada"}</p>
        <p><strong>Sin observar:</strong> {result.unobserved.length} criterios</p><p>{result.recommendation}</p>
        <p>Registrado por {displayed?.created_by} · {displayed?.created_at}</p>
        <details><summary>Respuestas y observaciones de esta versión</summary>
          {result.results.map(r=><article key={r.criterionId}><h3>{r.title} · {score(r.score)}</h3><p>{r.response||"Sin respuesta registrada"}</p><p>{r.observation||"Sin observación registrada"}</p>
            <p>Evidencias: {r.evidenceIds.map(id=>room.documents.find(d=>d.id===id)?.name??id).join(", ")||"Ningún adjunto vinculado"}</p></article>)}</details>
      </>:<p>Guarda la primera versión para generar resultados.</p>}
      <button disabled={busy||!staff||displayed?.review.status!=="human_validated"} onClick={()=>task(downloadExport)}>Exportar esta versión para cliente con consentimiento</button>
    </section>
    <section><h2>Talent Evidence Room</h2><p>Documentos internos protegidos. PDF, texto, PNG o JPEG, hasta 5 MiB. Se descargan como adjuntos.</p>
      <fieldset disabled={busy}><legend>Adjuntar evidencia</legend>
        <label>Documento<input type="file" accept="application/pdf,text/plain,image/png,image/jpeg" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
        {staff?<label className="t05-check"><input type="checkbox" checked={share} onChange={e=>setShare(e.target.checked)}/>Autorizar metadatos en el expediente para cliente</label>:null}
        <button disabled={!file} onClick={()=>task(async()=>{
          const body=new FormData();body.set("file",file!);body.set("applicationId",room.app.id);body.set("shareable",String(share));
          await request("",body);await load(room.run.id,true);setMessage("Documento protegido guardado.");
        })}>Subir documento</button>
      </fieldset>
      <ul>{room.documents.map(d=><li key={d.id}><a href={api+"?action=document&id="+d.id}>{d.name}</a> · {d.byte_size} bytes
        <small>SHA-256: {d.sha256}</small></li>)}</ul>
    </section>
    <section><h2>Simulaciones y roleplays vinculados</h2>
      <p>Se muestran referencias revisadas del mismo expediente, sin copiar respuestas ni modificar el progreso académico.</p>
      {(room.simulationEvidence??[]).length?(room.simulationEvidence??[]).map(card=><article key={card.sourceId}>
       <h3>Simulación revisada · versión {card.sourceVersion}</h3><p>Revisión humana: {card.humanReviewer}</p>
       <p>Rúbrica: {card.rubricVersion}</p><ul>{card.limits.map(limit=><li key={limit}>{limit}</li>)}</ul>
      </article>):<p>No hay simulaciones revisadas con consentimiento vigente para mostrar.</p>}
    </section>
    <section><h2>Calendario de entrevistas</h2><a href={api+"?action=calendar&run="+room.run.id}>Descargar calendario ICS</a>
      {staff?<fieldset disabled={busy}><legend>Programar entrevista</legend><label>Fecha y hora local<input type="datetime-local" value={date} onChange={e=>setDate(e.target.value)}/></label>
        <p>La hora se convierte a UTC desde la zona del navegador al guardar.</p>
        <label>Duración en minutos<input type="number" min={15} max={240} value={duration} onChange={e=>setDuration(Number(e.target.value))}/></label>
        <button disabled={!date} onClick={()=>task(async()=>{await request("",{action:"schedule",applicationId:room.app.id,date:new Date(date).toISOString(),duration});await load(room.run.id,true);})}>Programar</button></fieldset>:null}
      <ul>{room.interviews.map(i=><li key={i.id}>{i.scheduled_at} · {i.duration_minutes} min · {i.status}
        {staff?<select aria-label={"Estado de entrevista "+i.scheduled_at} disabled={busy} value={i.status} onChange={e=>task(async()=>{await request("",{action:"interview_status",interviewId:i.id,status:e.target.value});await load(room.run.id,true);})}>
          <option value="scheduled">Programada</option><option value="completed">Completada</option><option value="cancelled">Cancelada</option><option value="no_show">No asistió</option></select>:null}</li>)}</ul>
    </section>
    <section><h2>Hiring Committee</h2><p>La nueva opinión se vincula a la última versión: v{room.revisions[0]?.version??0}. No cambia automáticamente la etapa de la postulación.</p>
      <fieldset disabled={busy||room.revisions[0]?.review.status!=="human_validated"}><legend>Registrar recomendación</legend>
        <label>Recomendación<select value={vote} onChange={e=>setVote(e.target.value)}><option value="hold">Mantener en revisión</option><option value="advance">Avanzar</option><option value="request_evidence">Solicitar evidencia</option><option value="decline">No recomendar, sujeto a revisión</option></select></label>
        <label>Justificación<textarea value={rationale} maxLength={4000} onChange={e=>setRationale(e.target.value)}/></label>
        <button disabled={!rationale.trim()} onClick={()=>task(async()=>{await request("",{action:"committee",revisionId:room.revisions[0].id,recommendation:vote,rationale});await load(room.run.id,true);setRationale("");})}>Registrar opinión</button>
      </fieldset>
      <ul>{room.committee.map(v=><li key={v.id}>{v.recommendation} · {v.rationale}<small>{v.created_by} · {v.created_at} · evaluación {v.revision_id}</small></li>)}</ul>
    </section></>:null}
    <section><h2>Comparar candidatos</h2><p>Solo se comparan postulaciones distintas de la misma vacante y con la misma versión de rúbrica. Se conserva el orden seleccionado.</p>
      <fieldset disabled={busy}><legend>Seleccionar de 2 a 10 expedientes</legend>{runs.map(r=><label key={r.id} className="t05-check"><input type="checkbox" checked={compareIds.includes(r.id)} disabled={!compareIds.includes(r.id)&&compareIds.length>=10}
        onChange={e=>setCompareIds(ids=>e.target.checked?[...ids,r.id]:ids.filter(id=>id!==r.id))}/>{applications.find(a=>a.id===r.application_id)?.name??r.application_id} · {r.id.slice(0,8)}</label>)}
        <button disabled={compareIds.length<2} onClick={()=>task(async()=>{setComparison(await request("?action=compare&runs="+compareIds.join(",")));})}>Comparar evidencia</button></fieldset>
      {comparison.length?<div className="t05-table" tabIndex={0} role="region" aria-label="Comparación"><table><thead><tr><th>Expediente</th><th>Estado</th><th>Resultado</th><th>Cobertura</th></tr></thead><tbody>
        {comparison.map(r=><tr key={r.applicationId}><th scope="row">{applications.find(a=>a.id===r.applicationId)?.name??r.applicationId}</th><td>{r.status}</td><td>{score(r.score)}</td><td>{pct(r.coverage)}</td></tr>)}</tbody></table>
        <table><caption>Resultados por competencia, con cobertura de evidencia</caption><thead><tr><th>Competencia</th>{comparison.map(r=><th key={r.applicationId}>{applications.find(a=>a.id===r.applicationId)?.name??r.applicationId}</th>)}</tr></thead><tbody>
          {comparison[0].competencies.map(c=><tr key={c.competency}><th scope="row">{c.competency}</th>{comparison.map(r=>{
            const item=r.competencies.find(x=>x.competency===c.competency);
            return <td key={r.applicationId}>{score(item?.score??null)} · {pct(item?.coverage??0)}</td>;
          })}</tr>)}</tbody></table></div>:null}
    </section>
    {staff?<section><h2>Editar rúbrica y publicar otra versión</h2><p>Las versiones existentes permanecen intactas. Puedes modificar criterios, pesos y anclajes conservando las referencias oficiales.</p>
      <fieldset disabled={busy}><legend>Editor autorizado</legend><button onClick={()=>{
        const source=templates.find(t=>t.program===program)!;setEditableRubric({...structuredClone(source),version:source.version+"-custom-1"});
      }}>Copiar plantilla seleccionada</button>
        {editableRubric?<><label>Identificador de la nueva versión<input value={editableRubric.version} maxLength={100} onChange={e=>setEditableRubric({...editableRubric,version:e.target.value})}/></label>
          {editableRubric.criteria.map(c=><details key={c.id}><summary>{c.title}</summary>
            <label>Peso del criterio<input type="number" min={0.01} max={100} step={0.01} value={c.weight} onChange={e=>setEditableRubric({...editableRubric,criteria:editableRubric.criteria.map(x=>x.id===c.id?{...x,weight:Number(e.target.value)}:x)})}/></label>
            <label>Complejidad<select value={c.complexity} onChange={e=>setEditableRubric({...editableRubric,criteria:editableRubric.criteria.map(x=>x.id===c.id?{...x,complexity:e.target.value}:x)})}><option value="fundamental">Fundamental</option><option value="applied">Aplicada</option><option value="strategic">Estratégica</option></select></label>
            <label>Pregunta de entrevista<textarea value={c.question} onChange={e=>setEditableRubric({...editableRubric,criteria:editableRubric.criteria.map(x=>x.id===c.id?{...x,question:e.target.value}:x)})}/></label>
            <label>Evidencia observable esperada<textarea value={c.observable} onChange={e=>setEditableRubric({...editableRubric,criteria:editableRubric.criteria.map(x=>x.id===c.id?{...x,observable:e.target.value}:x)})}/></label>
            {c.anchors.map((anchor,index)=><label key={index}>Anclaje {index+1}<textarea value={anchor} onChange={e=>setEditableRubric({...editableRubric,criteria:editableRubric.criteria.map(x=>x.id===c.id?{...x,anchors:x.anchors.map((a,i)=>i===index?e.target.value:a)}:x)})}/></label>)}
            <p>Competencias y procedencia oficial: {c.competencies.join(", ")} · nivel {c.source.level}.</p>
          </details>)}
          <button disabled={!editableRubric.version.trim()} onClick={()=>task(async()=>{await request("",{action:"rubric",definition:editableRubric});setMessage("Nueva versión publicada. Recarga la página para seleccionarla.");})}>Publicar nueva versión</button></>:null}
      </fieldset>
    </section>:null}
  </main>;
}
