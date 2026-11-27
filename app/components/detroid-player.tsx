'use client';

import {useEffect,useId,useRef,useState,type FormEvent} from 'react';
import type {Locale} from '../../lib/localization/shared';
import type {DetroidCopy} from '../../lib/localization/detroid';
import type {WriteRequest} from '../../lib/detroid/http';
import {DetroidRequestError,readJourney,writeAndRead,type AttemptJourney,type FlowProblem} from '../../lib/detroid/client';
import DetroidJourney from './detroid-journey';
import DetroidAnalysis from './detroid-analysis';
import DetroidSubmission from './detroid-submission';
import DetroidAttempts from './detroid-attempts';
import {ArrowRight, Building2, Info, Play} from 'lucide-react';
import './detroid-player.css';
import { Button } from "../ui";

export default function DetroidPlayer({initial,locale,copy:t,experienceEnabled=false,chapter=1}:{initial:AttemptJourney|null;locale:Locale;copy:DetroidCopy;experienceEnabled?:boolean;chapter?:number}){
 const [attempt,setAttempt]=useState(initial),[company,setCompany]=useState(initial?.company??'Horizonte');
 const [choice,setChoice]=useState(''),[reason,setReason]=useState(''),[confidence,setConfidence]=useState('50'),[assistance,setAssistance]=useState<'independent'|'guided'>('independent');
 const [pending,setPending]=useState<WriteRequest|null>(null),[busy,setBusy]=useState(false),[problem,setProblem]=useState<FlowProblem|null>(null),[confirmed,setConfirmed]=useState(false);
 const [needsReload,setNeedsReload]=useState(false);
 const flight=useRef(false),controller=useRef<AbortController|null>(null),form=useRef<HTMLFormElement>(null),completeHeading=useRef<HTMLHeadingElement>(null),prefix=useId();
 useEffect(()=>()=>{const active=controller.current;controller.current=null;active?.abort();},[]);
 function loseAccess(){
  const active=controller.current;controller.current=null;active?.abort();flight.current=false;
  setBusy(false);setAttempt(null);setPending(null);setReason('');setChoice('');setCompany('');setConfirmed(false);setNeedsReload(false);setProblem('access');
 }
 const blocked=busy||pending!==null||needsReload||problem==='access';
 async function run(input:WriteRequest|null){
  if(flight.current)return;
  flight.current=true;setBusy(true);setConfirmed(false);setProblem(null);
  const abort=new AbortController();controller.current=abort;
  const timer=setTimeout(()=>abort.abort(),20000);
  try{
   const next=input?await writeAndRead(input,locale,abort.signal):await readJourney(attempt!.id,locale,abort.signal);
   if(controller.current!==abort)return;
   setAttempt(next);setCompany(next.company);setPending(null);setChoice('');setNeedsReload(false);
   if(input?.action==='submit')setReason('');
   setConfirmed(input!==null);
   const url=new URL(window.location.href);url.searchParams.set('attempt',next.id);window.history.replaceState(window.history.state,'',url.pathname+url.search);
   // Announce and focus the next decision only after the authorized readback.
   if(input?.action!=='rename')requestAnimationFrame(()=>next.finished?completeHeading.current?.focus():form.current?.querySelector<HTMLElement>('legend')?.focus());
  }catch(error){
   if(abort.signal.aborted&&controller.current!==abort)return;
   const kind=error instanceof DetroidRequestError?error.problem:'retry';setProblem(kind);
   if(kind==='conflict'||(input===null&&kind==='retry'))setNeedsReload(true);
   if(kind!=='retry')setPending(null);
   if(kind==='access')loseAccess();
  }finally{clearTimeout(timer);if(controller.current===abort){setBusy(false);flight.current=false;}}
 }
 function send(input:WriteRequest){if(flight.current)return;setPending(input);void run(input);}
 function start(event:FormEvent){event.preventDefault();send({action:'start',id:crypto.randomUUID(),company,...(chapter===1?{}:{chapter})});}
 function submit(event:FormEvent){
  event.preventDefault();if(!attempt)return;
  send({action:'submit',id:attempt.id,revision:attempt.revision,command:{requestId:crypto.randomUUID(),node:attempt.current,choice,reason,confidence:Number(confidence),assistance}});
 }
 const message=problem==='retry'?t.retryNotice:problem==='conflict'?t.conflict:problem==='access'?t.access:problem==='invalid'?t.invalid:null;
 if(problem==='access')return <section className="detroid-player"><p role="alert">{t.access}</p><a href="/login">{t.login}</a></section>;
 return <section className="detroid-player" lang={locale} aria-busy={busy}>
  <header className="detroid-start-header">
    <span className="detroid-eyebrow"><Play size={15} aria-hidden="true"/>{({es:'SIMULACIONES',en:'SIMULATIONS',pt:'SIMULAÇÕES',fr:'SIMULATIONS'})[locale]}</span>
    <h1>{attempt?t.heading:({es:'Convierte la teoría en experiencia',en:'Turn theory into experience',pt:'Transforme teoria em experiência',fr:'Transformez la théorie en expérience'})[locale]}</h1>
    <p>{attempt?t.intro:({es:'Toma decisiones y desarrolla tus competencias a través de escenarios profesionales.',en:'Make decisions and develop your skills through professional scenarios.',pt:'Tome decisões e desenvolva suas competências em cenários profissionais.',fr:'Prenez des décisions et développez vos compétences à travers des scénarios professionnels.'})[locale]}</p>
    {!attempt&&<details className="detroid-scenario-context"><summary>{({es:'Sobre este escenario',en:'About this scenario',pt:'Sobre este cenário',fr:'À propos de ce scénario'})[locale]}</summary><p>{t.heading}. {t.intro}</p></details>}
   </header>
  <DetroidAttempts currentId={attempt?.id??null} locale={locale} copy={t.attempts} onAccessLost={loseAccess}/>
  <p role="status" aria-live="polite">{busy?t.saving:confirmed?t.saved:''}</p>
  {message&&<p role="alert">{message}</p>}
  {pending&&!busy&&<Button variant="secondary" onClick={()=>void run(pending)}>{t.retry}</Button>}
  {needsReload&&attempt&&!busy&&<Button variant="secondary" onClick={()=>void run(null)}>{t.reload}</Button>}
  {!attempt?<form className="detroid-start-form" onSubmit={start}><fieldset disabled={blocked}>
     <legend><span className="detroid-start-legend-icon"><Building2 size={24} aria-hidden="true"/></span><span>{t.start}</span></legend>
     <p className="detroid-start-description">{({es:'Define el nombre de tu empresa simulada y prepárate para el reto.',en:'Name your simulated company and get ready for the challenge.',pt:'Defina o nome da sua empresa simulada e prepare-se para o desafio.',fr:'Nommez votre entreprise simulée et préparez-vous au défi.'})[locale]}</p>
     <label className="detroid-start-label" htmlFor={prefix+'-company'}>{t.company}</label>
     <input id={prefix+'-company'} value={company} onChange={event=>setCompany(event.target.value)} required maxLength={80}/>
     <p className="detroid-start-hint"><Info size={16} aria-hidden="true"/>{({es:'Puedes utilizar un nombre real o inventado.',en:'You can use a real or fictional name.',pt:'Você pode usar um nome real ou inventado.',fr:'Vous pouvez choisir un nom réel ou fictif.'})[locale]}</p>
     <button className="detroid-start-button" type="submit"><span>{t.start}</span><ArrowRight size={20} aria-hidden="true"/></button>
    </fieldset></form>:<>
   <a href={'/detroid?attempt='+encodeURIComponent(attempt.id)}>{t.resumeLink}</a>
   {experienceEnabled&&<p><a href={'/detroid/experiencia?attempt='+encodeURIComponent(attempt.id)}>Prisma · {({es:'Ver mi experiencia',en:'View my experience',pt:'Ver minha experiência',fr:'Voir mon expérience'})[locale]}</a></p>}
   <DetroidJourney key={attempt.id+':'+attempt.revision} journey={attempt} company={attempt.company} labels={t.journey} lang={locale}/>
   <details><summary>{t.company}</summary><form onSubmit={event=>{event.preventDefault();send({action:'rename',id:attempt.id,revision:attempt.revision,company,...(chapter===1?{}:{chapter})});}}><fieldset disabled={blocked}><label htmlFor={prefix+'-company'}>{t.company}</label><input id={prefix+'-company'} value={company} onChange={event=>setCompany(event.target.value)} required maxLength={80}/><Button variant="secondary" type="submit">{t.rename}</Button></fieldset></form></details>
   {attempt.finished?<section><h2 ref={completeHeading} tabIndex={-1}>{t.complete}</h2><p>{t.review}</p><DetroidSubmission key={attempt.id} attempt={attempt} locale={locale} copy={t} onAccessLost={loseAccess}/><DetroidAnalysis key={attempt.id+':'+attempt.revision} attempt={attempt} locale={locale} copy={t} onAccessLost={loseAccess}/></section>:<form ref={form} onSubmit={submit}><fieldset disabled={blocked}>
    <legend tabIndex={-1}>{t.decision}</legend><p>{attempt.nodes.find(node=>node.id===attempt.current)?.title}</p>
    {attempt.choices.map(option=><label className="detroid-option" key={option.id}><input type="radio" name={prefix+'-choice'} value={option.id} checked={choice===option.id} onChange={()=>setChoice(option.id)} required/>{option.label}</label>)}
    <label htmlFor={prefix+'-reason'}>{t.reason}</label><textarea id={prefix+'-reason'} value={reason} onChange={event=>setReason(event.target.value)} required minLength={10} maxLength={4000}/>
    <label htmlFor={prefix+'-confidence'}>{t.confidence}</label><input id={prefix+'-confidence'} type="number" min={0} max={100} step={1} required value={confidence} onChange={event=>setConfidence(event.target.value)}/>
    <label htmlFor={prefix+'-assistance'}>{t.assistance}</label><select id={prefix+'-assistance'} value={assistance} onChange={event=>setAssistance(event.target.value as 'independent'|'guided')}><option value="independent">{t.independent}</option><option value="guided">{t.guided}</option></select>
    <Button variant="secondary" type="submit">{t.save}</Button>
   </fieldset></form>}
  </>}
 </section>;
}
