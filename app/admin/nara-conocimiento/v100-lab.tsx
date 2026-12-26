'use client';
import {useState,useTransition} from 'react';
import {runNaraV100} from './v100-action';
import type {V100LabResult} from '../../../lib/nara/experimental-v100/owner-lab';
import styles from './site-brain-admin.module.css';
const scenarios=[['bilingual','Comprensión bilingüe'],['contradiction','Contradicciones y permisos'],['uncertainty','Consulta fuera del dominio'],['causal','Causalidad y correlación']] as const;
const pct=(x:number)=>(x*100).toFixed(2)+'%';
export default function V100Lab(){
 const [scenario,setScenario]=useState<string>('bilingual');const [result,setResult]=useState<V100LabResult|null>(null);const [error,setError]=useState('');const [busy,startTransition]=useTransition();
 function run(){if(busy)return;setResult(null);setError('');startTransition(async()=>{try{const response=await runNaraV100(scenario);if(response.ok)setResult(response.result);else setError(response.message);}catch{setError('No se pudo ejecutar el escenario.');}});}
 return <section className={styles.panel} aria-labelledby="nara-v100-title">
  <p className={styles.eyebrow}>NARA · V100 · CANDIDATO EXPERIMENTAL</p><h2 id="nara-v100-title">Núcleo cognitivo experimental</h2>
  <p>Ejecuta inferencia con pesos preparados fuera de línea. Los escenarios son sintéticos, no incluyen datos reales y no autorizan acciones.</p>
  <div className={styles.stats}><div className={styles.metric}><span>Versión candidata</span><strong>V100</strong></div><div className={styles.metric}><span>Activación persistente</span><strong>Bloqueada</strong></div><div className={styles.metric}><span>Operaciones reales</span><strong>0</strong></div></div>
  <div className={styles.controls}><label>Escenario <select value={scenario} disabled={busy} onChange={e=>{setScenario(e.target.value);setResult(null);setError('');}}>{scenarios.map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label><button type="button" className="btn" onClick={run} disabled={busy}>{busy?'Evaluando…':'Ejecutar escenario V100'}</button></div>
  {error&&<p role="alert">{error}</p>}
  {result&&<div className={styles.receipt} aria-live="polite"><h3>Resultado del escenario</h3><p>Clasificación: {result.observed.classification} · Idioma: {result.observed.language}</p><p>Abstención: {result.observed.abstained?'Sí':'No'} · Contradicciones: {result.observed.contradictions} · Alertas causales: {result.observed.causalWarnings}</p><h3>Evaluación sintética fuera de línea</h3><p>Precisión: {pct(result.syntheticEvaluation.testAccuracy)} · Recall bilingüe: {pct(result.syntheticEvaluation.bilingualRecall)} · Recall de planificación: {pct(result.syntheticEvaluation.planningRecall)} · Clasificación adversarial: {pct(result.syntheticEvaluation.adversarialClassificationAccuracy)}</p><p>Casos humanos verificados: 0. No certificado. No equivale a precisión del soporte ni a conciencia.</p></div>}
  <p className={styles.details}>V72 continúa disponible. Este laboratorio no modifica el motor productivo, no entrena por solicitud y no activa ciclos persistentes.</p>
 </section>;
}
