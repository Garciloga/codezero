'use client';
import {useState,useTransition} from 'react';
import {runNaraLab} from './experimental-action';
import type {LabResult,LabScenario} from '../../../scripts/lib/nara-experimental-lab-v72.mjs';
import styles from './site-brain-admin.module.css';
const labels:Record<string,string>={
 check_hypothetical_scope:'Comprobar alcance hipotético',review_missing_premise:'Revisar premisa faltante',review_conditional_limits:'Revisar límites de la conclusión',
 hypothetical_pass:'Completada en simulación',hypothetical_obstacle:'Obstáculo simulado',pending:'Pendiente',
 hypothetical_objective_met:'Objetivo hipotético alcanzado',hypothetical_objective_not_met:'Objetivo hipotético no alcanzado',
 synthetic_obstacle_at_task_2:'Obstáculo simulado en la tarea 2',uncompleted_tasks:'Tareas sin completar',
 review_obstacle_and_revise_hypothetical_plan:'Revisar el obstáculo y ajustar el plan hipotético',review_remaining_dependencies:'Revisar dependencias pendientes',
 submit_hypothetical_results_for_independent_review:'Enviar resultados hipotéticos a revisión independiente'
};
const label=(code:string)=>labels[code]??code;
export default function ExperimentalLab(){
 const [scenario,setScenario]=useState<LabScenario>('clear');
 const [result,setResult]=useState<LabResult|null>(null);
 const [error,setError]=useState('');
 const [busy,startTransition]=useTransition();
 function run(){if(busy)return;setResult(null);setError('');startTransition(async()=>{try{const response=await runNaraLab(scenario);if(response.ok)setResult(response.result);else setError(response.message);}catch{setError('No fue posible completar la simulación.');}});}
 return <section className={styles.panel} aria-labelledby="nara-experimental-title">
  <p className={styles.eyebrow}>NARA · V72 · EXPERIMENTAL</p>
  <h2 id="nara-experimental-title">Laboratorio de razonamiento</h2>
  <p>Simula una revisión de asistencia y observa cómo Nara propone un objetivo, estructura las tareas, evalúa el plan y revisa su resultado. Solo para el propietario.</p>
  <div className={styles.stats}>
   <div className={styles.metric}><span>Versión de investigación</span><strong>V72</strong></div>
   <div className={styles.metric}><span>Simulación y autoevaluación</span><strong>V71–72</strong></div>
   <div className={styles.metric}><span>Acciones operativas autorizadas</span><strong>0</strong></div>
  </div>
  <div className={styles.controls}>
   <label>Escenario <select disabled={busy} value={scenario} onChange={e=>{setScenario(e.target.value as LabScenario);setResult(null);setError('');}}><option value="clear">Recorrido sin obstáculos</option><option value="obstacle">Obstáculo en tarea 2</option></select></label>
   <button type="button" className="btn" disabled={busy} onClick={run}>{busy?'Simulando…':'Aceptar revisión y simular'}</button>
  </div>
  <p className={styles.details}>La aceptación es solo para la simulación. No consulta expedientes reales, no cambia permisos, no ejecuta acciones ni demuestra conciencia. El motor de soporte vigente permanece separado.</p>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {result&&<div className={styles.receipt} aria-live="polite">
   <h3>{label(result.evaluation.status)}</h3>
   <p>{result.evaluation.completed} de {result.evaluation.expected} tareas completadas hipotéticamente.</p>
   <ol>{result.tasks.map(t=><li key={t.id}>{label(t.code)} — <strong>{label(t.result)}</strong></li>)}</ol>
   <h3>Desviaciones</h3>{result.evaluation.deviations.length?<ul>{result.evaluation.deviations.map(x=><li key={x}>{label(x)}</li>)}</ul>:<p>Ninguna en este escenario sintético.</p>}
   <h3>Propuestas de revisión</h3><ul>{result.evaluation.proposals.map(x=><li key={x}>{label(x)}</li>)}</ul>
  </div>}
 </section>;
}
