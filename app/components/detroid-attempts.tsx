'use client';
import {useEffect,useId,useRef,useState} from 'react';
import type {Locale} from '../../lib/localization/shared';
import type {AttemptsCopy} from '../../lib/localization/detroid-attempts';
import type {PersonalAttempts} from '../../lib/detroid/attempt-list';
import {DetroidRequestError,readAttempts,type FlowProblem} from '../../lib/detroid/client';
import DetroidAttemptRecords from './detroid-attempt-records';
import {History, ArrowRight, Info} from 'lucide-react';
import { Button } from "../ui";

export default function DetroidAttempts({currentId,locale,copy:t,onAccessLost}:{currentId:string|null;locale:Locale;copy:AttemptsCopy;onAccessLost:()=>void}){
 const [page,setPage]=useState<PersonalAttempts|null>(null),[before,setBefore]=useState<string|null>(null),[busy,setBusy]=useState(false),[problem,setProblem]=useState<FlowProblem|null>(null);
 const controller=useRef<AbortController|null>(null),flight=useRef(false),heading=useRef<HTMLHeadingElement>(null),prefix=useId();
 useEffect(()=>()=>{const active=controller.current;controller.current=null;active?.abort();},[]);
 async function run(cursor:string|null){
  if(flight.current)return;flight.current=true;setBusy(true);setPage(null);setProblem(null);setBefore(cursor);
  const abort=new AbortController();controller.current=abort;const timer=setTimeout(()=>abort.abort(),20000);
  try{
   const next=await readAttempts(cursor,abort.signal);if(controller.current!==abort)return;
   setPage(next);requestAnimationFrame(()=>heading.current?.focus());
  }catch(error){
   if(controller.current!==abort)return;
   const kind=error instanceof DetroidRequestError?error.problem:'retry';setProblem(kind);
   if(kind==='access')onAccessLost();
  }finally{clearTimeout(timer);if(controller.current===abort){flight.current=false;setBusy(false);}}
 }
 return <section className="detroid-attempts" aria-labelledby={prefix+'-title'} aria-busy={busy}>
  <h2 className="detroid-visually-hidden" ref={heading} id={prefix+'-title'} tabIndex={-1}>{t.title}</h2>
  <button className="detroid-history-action" type="button" disabled={busy} onClick={()=>void run(null)}>
   <History size={20} aria-hidden="true"/><span>{page||problem?t.refresh:t.load}</span><ArrowRight size={18} aria-hidden="true"/>
  </button>
  <details className="detroid-attempts-notice"><summary><Info size={16} aria-hidden="true"/>{t.title}</summary><p>{t.notice}</p></details>
  {busy&&<p role="status" aria-live="polite">{t.loading}</p>}
  {problem&&<><p role="alert">{t.failed}</p><Button variant="secondary" disabled={busy} onClick={()=>void run(before)}>{t.retry}</Button></>}
  {page&&<><DetroidAttemptRecords attempts={page.attempts} currentId={currentId} locale={locale} copy={t}/>{page.nextCursor&&<Button variant="secondary" disabled={busy} onClick={()=>void run(page.nextCursor)}>{t.older}</Button>}</>}
 </section>;
}
