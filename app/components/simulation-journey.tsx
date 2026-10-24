'use client';
import {useState} from 'react';
import type {SimulatorScenario} from '../../lib/situation-simulator';
import LocalizedContent from './localization/client';
/** The visual state reflects confirmed choices only. Navigation cannot complete a step. */
export default function SimulationJourney({scenario,completed,revealed,onRewind}:{scenario:SimulatorScenario;completed:number;revealed:boolean;onRewind:(step:number)=>void}){
 const [visual,setVisual]=useState(false);
 return <LocalizedContent><section className="gx-simulation-journey" aria-label="Recorrido del caso"><div className="gx-case-actions" role="group" aria-label="Presentación del recorrido"><button type="button" className="gx-secondary" aria-pressed={!visual} onClick={()=>setVisual(false)}>Lista del recorrido</button><button type="button" className="gx-secondary" aria-pressed={visual} onClick={()=>setVisual(true)}>Vista con profundidad</button></div>
  <ol className={visual?'gx-simulation-path is-spatial':'gx-simulation-path'}>{scenario.steps.map((step,i)=><li key={i} data-status={i<completed?'done':i===completed?'current':'pending'}><span>{i+1}</span><p>{step.prompt}</p>{i<completed?<button className="gx-secondary" type="button" onClick={()=>onRewind(i)}>Volver a decidir <span>{i+1}</span></button>:<small>{i===completed&&!revealed?'Decisión actual':'Pendiente'}</small>}</li>)}</ol>
  <p>La profundidad es una ayuda visual. Solo confirmar una decisión avanza el caso; volver a decidir no crea otro intento guardado.</p>
 </section></LocalizedContent>;
}
