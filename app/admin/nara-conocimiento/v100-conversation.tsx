'use client';
import {useState,useTransition} from 'react';
import {converseV100,clearV100Context,type ConversationResponse} from './v100-conversation-action';
import styles from './site-brain-admin.module.css';
type Success=Extract<ConversationResponse,{ok:true}>['result'];
export default function V100Conversation(){
 const [question,setQuestion]=useState(''),[remember,setRemember]=useState(false),[useContext,setUseContext]=useState(false),[result,setResult]=useState<Success|null>(null),[last,setLast]=useState(''),[source,setSource]=useState(''),[message,setMessage]=useState('');
 const [busy,start]=useTransition();
 function ask(approveSource?:string){
  const q=approveSource?last:question;if(!q.trim()||busy)return;
  setMessage('');if(!approveSource){setResult(null);setSource('');setLast(q);}
  start(async()=>{try{const r=await converseV100({question:q,remember,useContext,...(approveSource?{approveSource}:{})});if(r.ok){setResult(r.result);if(r.result.learningSaved)setMessage('Fuente corregida y aprobada para esta consulta.');}else setMessage(r.message);}catch{setMessage('No se pudo completar la consulta.');}});
 }
 return <section className={styles.panel} id="conversacion-v100" aria-labelledby="v100-conversation-title">
 <p className={styles.eyebrow}>NARA · CONVERSACIÓN EXPERIMENTAL V100</p><h2 id="v100-conversation-title">Conversa con el núcleo cognitivo</h2>
 <p>Solo propietario. Pregunta sobre información pública de Garciloga; no introduzcas datos personales. La memoria opcional guarda una referencia pública, no la conversación.</p>
 <form onSubmit={e=>{e.preventDefault();ask();}}><label>Pregunta<textarea value={question} maxLength={280} disabled={busy} onChange={e=>{setQuestion(e.target.value);setResult(null);setSource('');}} required/></label>
 <label><input type="checkbox" checked={remember} disabled={busy} onChange={e=>{setRemember(e.target.checked);setResult(null);}}/> Recordar fuente pública durante 30 días</label>
 <label><input type="checkbox" checked={useContext} disabled={busy} onChange={e=>{setUseContext(e.target.checked);setResult(null);}}/> Usar último tema autorizado</label>
 <button type="submit" className="btn" disabled={busy||!question.trim()}>Preguntar a Nara V100</button></form>
 <button type="button" className="btn secondary" disabled={busy} onClick={()=>start(async()=>{try{const r=await clearV100Context();setResult(null);setSource('');setMessage(r.ok?'Memoria y corrección eliminadas.':'Memoria no disponible o no eliminada.');}catch{setMessage('No se pudo eliminar la memoria.');}})}>Borrar memoria y corrección</button>
 {message&&<p role="status">{message}</p>}
 {result&&<div className={styles.receipt} aria-live="polite"><h3>Respuesta</h3><p>{result.answer}</p>
 <p>Diagnóstico experimental: {result.diagnostic.classification} · {result.diagnostic.language} · Contradicciones: {result.diagnostic.contradictions} · Abstención: {result.diagnostic.abstained?'Sí':'No'}</p>
 {result.sources.map(x=><p key={x.url}><a href={x.url}>{x.title}</a></p>)}
 <p>Memoria: {result.memoryAvailable?(result.remembered?'Fuente guardada':'Sin nuevo registro'):'No disponible'} · Contexto usado: {result.usedContext?'Sí':'No'} · Corrección aplicada: {result.correctionApplied?'Sí':'No'}</p>
 {result.memoryAvailable&&result.alternatives.length>0&&<div><label>Fuente alternativa verificada<select value={source} disabled={busy} onChange={e=>setSource(e.target.value)}><option value="">Seleccionar fuente</option>{result.alternatives.map(x=><option key={x.url} value={x.url}>{x.title}</option>)}</select></label><button type="button" className="btn secondary" disabled={busy||!source} onClick={()=>ask(source)}>Aprobar corrección de fuente</button><p>Guarda una preferencia para esta consulta, no cambia los pesos neuronales ni las reglas de seguridad.</p></div>}
 </div>}
 </section>;
}
