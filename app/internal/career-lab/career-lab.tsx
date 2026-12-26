"use client";
import LocalizedContent from "../../components/localization/client";

import { useState } from "react";
import type { LabAnswer, LabRequest, LabResponse } from "../../../lib/career-lab";
import type { CareerPositionKey } from "../../../lib/career-guidance";
import { startLearningPath, transitionLearningPath } from "../../../lib/career-learning-path";
import type { LearningAction, LearningPath } from "../../../lib/career-learning-path";
import LearningPathView from "./learning-path";
import { Button, Checkbox, RadioGroup, Select } from "../../ui";
const band={preliminary:"Preliminar",medium:"Media",strong:"Alta"};
const gate={ready_now:"Evidencia de experiencia suficiente en este escenario",near_ready:"Requiere ampliar evidencia",future_progression:"Progresión futura",insufficient_evidence:"Sin evidencia de experiencia"};
export default function CareerLab({fixtures,version}:{fixtures:{key:string;label:string}[];version:string}){
 const [enabled,setEnabled]=useState(false),[mode,setMode]=useState<LabRequest["mode"]>("guided");
 const [fixture,setFixture]=useState("developer"),[experience,setExperience]=useState<LabRequest["experience"]>("unknown");
 const [data,setData]=useState<LabResponse|null>(null),[answers,setAnswers]=useState<LabAnswer[]>([]);
 const [option,setOption]=useState<number|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [selectedPath,setSelectedPath]=useState<CareerPositionKey|null>(null);
 const [paths,setPaths]=useState<Partial<Record<CareerPositionKey,LearningPath>>>({});
 const [feedback,setFeedback]=useState<Record<string,string>>({});
 async function run(nextAnswers:LabAnswer[]){
  setBusy(true);setError("");
  try{
   const response=await fetch("/api/internal/career-lab",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({version,synthetic:true,enabled:true,mode,answers:nextAnswers,experience,...(mode==="fixture"?{fixture}:{})}),cache:"no-store"});
   const result=await response.json();
   if(!response.ok) throw Error(result.error==="NOT_FOUND"?"Tu sesión no tiene acceso a este laboratorio.":result.error==="CAREER_MODEL_CHANGED"?"El modelo cambió. Recarga el laboratorio.":"No se pudo calcular el escenario. Intenta otra vez.");
   setData(result);setAnswers(nextAnswers);setOption(null);
  }catch(e){setError(e instanceof Error?e.message:"No se pudo completar la prueba.");}finally{setBusy(false);}
 }
 function reset(){setData(null);setAnswers([]);setOption(null);setError("");setSelectedPath(null);setPaths({});setFeedback({});}
 const path=selectedPath?paths[selectedPath]??null:null;
 function selectPath(position:CareerPositionKey|null){
  setSelectedPath(position);
  if(position)setPaths(previous=>({...previous,[position]:previous[position]??startLearningPath(position)}));
 }
 function decideLearning(action:LearningAction){
  if(!selectedPath)return;
  setPaths(previous=>{
   const current=previous[selectedPath];
   return current?{...previous,[selectedPath]:transitionLearningPath(current,action)}:previous;
  });
 }
 return <LocalizedContent><main className="wrap career-lab">
 <div className="nav"><div><span className="pill">FASE 0 · SOLO PROPIETARIO</span><h1>Laboratorio Career Guidance</h1></div><a className="btn secondary" href="/admin">Panel de control</a></div>
 <div className="card"><h2>Prueba un personaje ficticio</h2><p>Diagnóstico, explicaciones y aprendizaje por decisiones. Las selecciones representan a un personaje de prueba. No ingreses información personal.</p>
 <p className="muted">Las respuestas y el recorrido se mantienen solo durante esta sesión de pantalla. Recargar o reiniciar los elimina. Las rúbricas son provisionales y no están validadas con resultados laborales.</p>
 <Checkbox className="lab-check" isSelected={enabled} onChange={e=>{setEnabled(e);reset();}} isDisabled={busy}>Habilitar la simulación temporal con datos sintéticos</Checkbox>
 {!data&&<div className="lab-controls">
 <Select label="Modo" value={mode} onChange={e=>setMode(e as LabRequest["mode"])} isDisabled={busy} options={[{ id: "guided", label: "Recorrido guiado: 8 actividades y hasta 3 comparaciones" }, { id: "fixture", label: "Escenario sintético precargado" }]} />
 {mode==="fixture"&&<Select label="Escenario" value={fixture} onChange={e=>setFixture(e)} isDisabled={busy} options={[...fixtures.map((f) => ({ id: String(f.key), label: String(f.label) }))]} />}
 <Select label="Experiencia ficticia" value={experience} onChange={e=>setExperience(e as LabRequest["experience"])} isDisabled={busy} options={[{ id: "unknown", label: "No aportada" }, { id: "limited", label: "Limitada" }, { id: "established", label: "Experiencia amplia de prueba" }]} />
 <Button disabled={!enabled||busy} onClick={()=>run([])}>{busy?"Calculando…":"Iniciar simulación"}</Button></div>}
 {data&&<Button variant="secondary" disabled={busy} onClick={reset}>Reiniciar y borrar la sesión de prueba</Button>}
 </div>
 {error&&<p role="alert" className="card">{error}</p>}
 <div aria-live="polite" aria-busy={busy}>
 {data?.activity&&<section className="card lab-section"><p className="muted">Base: {data.completedBase} de 8 · Comparaciones: {data.completedExtra} de máximo 3</p><progress value={data.completedBase} max={8} aria-label="Actividades base completadas"/>
 <h2>{data.activity.title}</h2><p>{data.activity.scenario}</p>
 <RadioGroup label="Decisión del personaje" name="decision" isDisabled={busy} value={option===null?undefined:String(option)} onChange={id=>setOption(Number(id))} options={data.activity.options.map((text,i)=>({ id: String(i), label: text }))} />
 <Button disabled={option===null||busy} onClick={()=>run([...answers,{key:data.activity!.key,option:option!}])}>{busy?"Calculando…":"Confirmar decisión"}</Button>
 </section>}
 {data&&data.lessons.length>0&&<section className="card lab-section"><h2>Aprendizaje después de decidir</h2><p>{data.lessons[data.lessons.length-1].lesson}</p><details><summary>Repasar decisiones anteriores</summary><ol>{data.lessons.map(l=><li key={l.key}>{l.lesson}</li>)}</ol></details></section>}
 {data?.result&&<>
 <section className="lab-section"><h2>Rutas para explorar</h2><p>Confianza {band[data.result.confidenceBand].toLowerCase()} · {data.evidenceCount} señales ficticias. Afinidad no equivale a probabilidad de conseguir empleo.</p>
 {!data.result.recommendations.length?<p className="card">No hay evidencia para recomendar una ruta. Puedes explorar cualquier módulo.</p>:<div className="grid grid2">{data.result.recommendations.map(r=><article className="card" key={r.position}><h3>{r.label}</h3><p><b>{r.affinityPercent}% de afinidad sintética</b>{r.practicallyTied?" · Ruta compatible por empate práctico":""}</p><p>{gate[r.experienceGate]}</p><details><summary>¿Por qué aparece?</summary><ul>{r.reasons.map(reason=><li key={reason.dimension}>{reason.label}: {Math.round(reason.score*100)}/100</li>)}</ul></details><Select label="Feedback de prueba" value={String(feedback[r.position]??"")} onChange={e=>setFeedback({...feedback,[r.position]:e})} options={[{ id: String(""), label: "Elige una respuesta" }, { id: String("Representa al personaje"), label: "Representa al personaje" }, { id: String("No lo representa"), label: "No lo representa" }, { id: String("No estoy seguro"), label: "No estoy seguro" }, { id: String("Explorar de todos modos"), label: "Explorar de todos modos" }]} /><p className="muted">El feedback queda temporalmente en pantalla y no modifica evidencia.</p><Button variant="secondary" onClick={()=>selectPath(r.position)}>Explorar módulo</Button></article>)}</div>}
 <p className="muted">{data.result.disclaimer}</p></section>
 <section className="card lab-section"><h2>Construye tu camino de aprendizaje</h2><p>Elige por interés, aunque la ruta no esté entre las recomendaciones. Cada decisión cambia la misión siguiente.</p>
 <Select label="Posición a explorar" value={selectedPath??""} onChange={e=>selectPath(e?e as CareerPositionKey:null)} options={[{ id: "", label: "Selecciona un módulo" }, ...data.catalog.map((r) => ({ id: String(r.position), label: String(`${r.label}${r.progression?" · progresión":""}`) }))]} />
 {path&&<LearningPathView key={path.position+":"+path.goal} path={path} onDecision={decideLearning}/> }</section>
 <section className="card lab-section"><h2>Las 16 posiciones</h2><div className="lab-table"><table><caption>Afinidad y cobertura de evidencia del escenario</caption><thead><tr><th>Posición</th><th>Afinidad</th><th>Dimensiones observadas</th><th>Experiencia</th></tr></thead><tbody>{data.catalog.map(r=><tr key={r.position}><td>{r.label}{r.progression?" · Progresión futura":""}</td><td>{r.coverage?r.affinityPercent+"%":"Sin evidencia"}</td><td>{r.coverage}</td><td>{gate[r.experienceGate]}</td></tr>)}</tbody></table></div></section>
 <details className="card lab-section"><summary>Cómo funciona esta prueba</summary><p>Modelo {version}. Las actividades usan selecciones cerradas y una rúbrica provisional de desempeño. Las comparaciones extra y la elección libre aportan preferencia. Las variables no observadas permanecen ausentes; no se rellenan con ceros.</p><p>Los perfiles canónicos y de frontera se construyen desde la matriz del propio modelo: sirven para comprobar coherencia matemática, no para validar utilidad real. Management se muestra como progresión, fuera del top 3 inicial.</p><ul>{data.dimensions.map(d=><li key={d.dimension}>{d.dimension}: {Math.round(d.score*100)}/100 · {d.maturity==="stable"?"evidencia repetida":"preliminar"}{d.tension.status==="mixed"?" · diferencia entre capacidad y preferencia":""}</li>)}</ul></details>
 </>}
 </div></main></LocalizedContent>;
}


