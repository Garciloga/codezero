'use client';
import {useEffect,useId,useRef,useState} from 'react';
import type {Locale} from '../../lib/localization/shared';
import type {FeedbackCopy} from '../../lib/localization/detroid-feedback';
import type {AcademicEvidenceReceipt} from '../../lib/detroid/academic-evidence';
import type {AcademicFeedback} from '../../lib/detroid/academic-feedback';
import {DetroidRequestError,readFeedback,type FlowProblem} from '../../lib/detroid/client';
import DetroidFeedbackRecords from './detroid-feedback-records';

export default function DetroidFeedback({attemptId,revision,receipt,locale,copy:t,onAccessLost}:{attemptId:string;revision:number;receipt:AcademicEvidenceReceipt;locale:Locale;copy:FeedbackCopy;onAccessLost:()=>void}){
 const [page,setPage]=useState<AcademicFeedback|null>(null),[older,setOlder]=useState(false),[before,setBefore]=useState<string|null>(null),[busy,setBusy]=useState(false),[problem,setProblem]=useState<FlowProblem|null>(null);
 const controller=useRef<AbortController|null>(null),flight=useRef(false),heading=useRef<HTMLHeadingElement>(null),prefix=useId();
 useEffect(()=>()=>{const active=controller.current;controller.current=null;active?.abort();},[]);
 async function run(cursor:string|null){
  if(flight.current)return;flight.current=true;setBusy(true);setProblem(null);setPage(null);setBefore(cursor);
  const abort=new AbortController();controller.current=abort;const timer=setTimeout(()=>abort.abort(),20000);
  try{
   const next=await readFeedback(attemptId,revision,receipt,cursor,abort.signal);
   if(controller.current!==abort)return;
   if(abort.signal.aborted)throw new DetroidRequestError('retry');
   setPage(next);setOlder(cursor!==null);requestAnimationFrame(()=>{if(controller.current===abort&&!abort.signal.aborted)heading.current?.focus();});
  }catch(error){
   if(controller.current!==abort)return;
   const kind=error instanceof DetroidRequestError?error.problem:'retry';setProblem(kind);
   if(kind==='access')onAccessLost();
  }finally{clearTimeout(timer);if(controller.current===abort){flight.current=false;setBusy(false);}}
 }
 return <section aria-labelledby={prefix+'-title'} aria-busy={busy}>
  <h4 ref={heading} id={prefix+'-title'} tabIndex={-1}>{t.title}</h4><p>{t.notice}</p>
  <p role="status" aria-live="polite">{busy?t.loading:''}</p>
  {problem&&<p role="alert">{t.failed}</p>}
  {problem&&<button type="button" disabled={busy} onClick={()=>void run(before)}>{t.retry}</button>}
  <button type="button" disabled={busy} onClick={()=>void run(null)}>{page||problem?t.refresh:t.load}</button>
  {page&&<><DetroidFeedbackRecords reviews={page.reviews} older={older} locale={locale} copy={t}/>{page.nextCursor&&<button type="button" disabled={busy} onClick={()=>void run(page.nextCursor)}>{t.older}</button>}</>}
 </section>;
}
