'use client';
import Link from 'next/link';
import {useMemo,useRef,useState} from 'react';
import LocalizedContent from './localization/client';
import {diagnosticResult,diagnosticStages,type DiagnosticStatus} from '../../lib/public-diagnostic';
import { Button, RadioGroup } from "../ui";

type Program={key:string;title:string;lessons:number;projects:number;levels:{number:number;title:string}[]};
const OPTIONS=['Todavía no lo he hecho','Lo he hecho con ayuda','Lo hago por mi cuenta','Lo hago y puedo enseñarlo'];
const STATUS:Record<DiagnosticStatus,string>={strong:'Ya lo haces: lo confirmarás con evidencia',reinforce:'Por reforzar',new:'Nuevo para ti'};

export default function PublicDiagnostic({programs,initial}:{programs:Program[];initial:string}){
 const [key,setKey]=useState(initial),[ratings,setRatings]=useState<Record<number,number>>({}),[shown,setShown]=useState(false);
 const resultRef=useRef<HTMLElement>(null);
 const program=programs.find(p=>p.key===key)??programs[0];
 const stages=useMemo(()=>diagnosticStages(program.levels),[program]);
 const complete=stages.every(s=>ratings[s.index]!==undefined);
 const result=shown&&complete?diagnosticResult(stages,stages.map(s=>ratings[s.index])):null;
 const focus=result?.focusLevel?program.levels.find(l=>l.number===result.focusLevel):null;
 const choose=(next:string)=>{setKey(next);setRatings({});setShown(false);};
 const reveal=()=>{setShown(true);requestAnimationFrame(()=>resultRef.current?.focus());};
 const register='/login?modo=registro&position='+encodeURIComponent(program.key);
 return <LocalizedContent>
  <section className="card diagnostic-picker"><label>Elige tu programa<select id="diagnostic-program" value={program.key} onChange={e=>choose(e.target.value)}>{programs.map(p=><option key={p.key} value={p.key} translate="no">{p.title}</option>)}</select></label></section>
  <form className="diagnostic-stages" onSubmit={e=>{e.preventDefault();if(complete)reveal();}}>
   {stages.map(stage=><fieldset className="card" key={program.key+stage.index}>
    <legend><span className="program-level"><span>Etapa</span> <span translate="no">{stage.index+1}</span></span> <span className="diagnostic-range"><span>Niveles</span> <span translate="no">{stage.from}–{stage.to}</span></span></legend>
    <ul className="diagnostic-topics">{stage.levels.map(l=><li key={l.number} translate="no">{l.title}</li>)}</ul>
    <p className="diagnostic-question">¿Qué tan cómodo te sientes hoy con estos temas?</p>
    <RadioGroup variant="cards" labelHidden label="¿Qué tan cómodo te sientes hoy con estos temas?" name={'stage-'+stage.index} value={ratings[stage.index]===undefined?undefined:String(ratings[stage.index])} onChange={id=>{setRatings(r=>({...r,[stage.index]:Number(id)}));setShown(false);}} options={OPTIONS.map((label,value)=>({ id: String(value), label }))} />
   </fieldset>)}
   <div className="public-actions"><Button type="submit" disabled={!complete}>Ver mi punto de partida</Button></div>
   {!complete&&<p className="public-field-help">Responde todas las etapas para ver tu resultado.</p>}
  </form>
  <section className="card diagnostic-result" ref={resultRef} tabIndex={-1} aria-live="polite" hidden={!result}>
   {result&&<>
    <h2>Tu punto de partida</h2>
    {focus?<p className="diagnostic-focus"><span>Te conviene poner más atención desde el nivel</span> <b translate="no">{focus.number} · {focus.title}</b></p>
     :<p className="diagnostic-focus">Ya trabajas con soltura en todas las etapas. Tu mayor reto será el proyecto final, que revisa una persona.</p>}
    <p className="muted">Todos los programas se cursan en orden desde el nivel 1; este resultado te dice dónde ir con más calma.</p>
    <h3>Cómo podrías verte al terminar</h3>
    <p>Al completar el programa habrás practicado estas etapas con casos, exámenes y proyectos:</p>
    <ol className="diagnostic-projection">{stages.map((stage,i)=>{const status=result.stages[i].status;return <li key={stage.index} data-status={status}>
     <span className="diagnostic-status">{STATUS[status]}</span>
     <span translate="no">{stage.levels.map(l=>l.title).join(' · ')}</span></li>;})}</ol>
    <div className="program-quick-facts"><span><span translate="no">{program.levels.length}</span> <span>niveles</span></span><span><span translate="no">{program.lessons}</span> <span>lecciones</span></span><span><span translate="no">{program.projects}</span> <span>proyectos</span></span></div>
    <div className="public-actions"><Link className="btn accent" href={register}>Empezar gratis con este programa</Link><Link className="btn secondary" href={'/programas/'+program.key}>Ver el temario completo</Link><Button variant="secondary" onClick={()=>{setRatings({});setShown(false);}}>Volver a responder</Button></div>
   </>}
  </section>
 </LocalizedContent>;
}
