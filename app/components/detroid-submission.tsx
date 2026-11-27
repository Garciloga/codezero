'use client';

import {useEffect,useId,useRef,useState,type FormEvent} from 'react';
import type {Locale} from '../../lib/localization/shared';
import type {DetroidCopy} from '../../lib/localization/detroid';
import type {AcademicEvidenceInput,AcademicEvidenceStatus} from '../../lib/detroid/academic-evidence';
import {DetroidRequestError,readSubmission,sendSubmission,type AttemptJourney,type FlowProblem} from '../../lib/detroid/client';

import DetroidFeedback from './detroid-feedback';
import { Button } from "../ui";

type Write={revision:number;submission:AcademicEvidenceInput};
export default function DetroidSubmission({attempt,locale,copy:t,onAccessLost}:{attempt:AttemptJourney;locale:Locale;copy:DetroidCopy;onAccessLost:()=>void}){
 const c=t.submission,prefix=useId();
 const [draft,setDraft]=useState(''),[assistance,setAssistance]=useState<'independent'|'guided'>('independent');
 const [status,setStatus]=useState<AcademicEvidenceStatus|null>(null),[pending,setPending]=useState<Write|null>(null);
 const [busy,setBusy]=useState(false),[problem,setProblem]=useState<FlowProblem|null>(null),[existing,setExisting]=useState(false);
 const controller=useRef<AbortController|null>(null),flight=useRef(false);
 useEffect(()=>()=>{const active=controller.current;controller.current=null;active?.abort();},[]);
 async function run(input:Write|null){
  if(flight.current)return;
  flight.current=true;setBusy(true);setProblem(null);
  const abort=new AbortController();controller.current=abort;const timer=setTimeout(()=>abort.abort(),20000);
  try{
   if(input){
    const result=await sendSubmission(attempt.id,input.revision,input.submission,abort.signal);
    if(controller.current!==abort)return;
    setStatus(result.status);setExisting(result.outcome==='existing');
    if(result.outcome==='submitted')setDraft('');
   }else{
    const result=await readSubmission(attempt.id,attempt.revision,abort.signal);
    if(controller.current!==abort)return;
    setStatus(result);
   }
   setPending(null);
  }catch(error){
   if(controller.current!==abort)return;
   const kind=error instanceof DetroidRequestError?error.problem:'retry';setProblem(kind);
   if(kind!=='retry')setPending(null);
   if(kind==='access'){setDraft('');setStatus(null);setPending(null);onAccessLost();}
  }finally{clearTimeout(timer);if(controller.current===abort){setBusy(false);flight.current=false;}}
 }
 function submit(event:FormEvent){
  event.preventDefault();if(flight.current||!status||status.receipt)return;
  const input={revision:status.revision,submission:{requestId:crypto.randomUUID(),draft,assistance}};
  setPending(input);void run(input);
 }
 const receipt=status?.receipt;
 const blocked=busy||pending!==null||problem==='conflict'||problem==='access';
 const message=problem==='retry'?c.failed:problem==='conflict'?c.conflict:problem==='invalid'?c.invalid:null;
 const editable=status!==null&&!receipt&&!blocked;
 return <section aria-labelledby={prefix+'-title'} aria-busy={busy}>
  <h3 id={prefix+'-title'}>{c.title}</h3>
  <p role="status" aria-live="polite">{busy?c.loading:''}</p>
  {message&&<p role="alert">{message}</p>}
  {pending&&!busy&&<Button variant="secondary" onClick={()=>void run(pending)}>{c.retry}</Button>}
  {!pending&&problem!=='conflict'&&<Button variant="secondary" disabled={busy} onClick={()=>void run(null)}>{status?c.refresh:c.prepare}</Button>}
  {receipt&&<><p>{c.recorded}</p><p>{receipt.reviewState==='reviewed'?c.reviewed:c.pending}</p><p>{c.submittedAt}: <time dateTime={receipt.submittedAt}>{new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(receipt.submittedAt))}</time></p><p>{c.notApproval}</p></>}
  {receipt?.reviewState==='reviewed'&&<DetroidFeedback key={receipt.submissionId} attemptId={attempt.id} revision={attempt.revision} receipt={receipt} locale={locale} copy={t.feedback} onAccessLost={onAccessLost}/>}
  {existing&&<p role="status">{c.existing}</p>}
  {editable?<form onSubmit={submit}>
   <p>{c.guidance}</p><p>{c.volatile}</p>
   <label htmlFor={prefix+'-draft'}>{c.draft}</label><textarea id={prefix+'-draft'} required value={draft} onChange={event=>setDraft(event.target.value)}/>
   <label htmlFor={prefix+'-assistance'}>{t.assistance}</label><select id={prefix+'-assistance'} value={assistance} onChange={event=>setAssistance(event.target.value as 'independent'|'guided')}><option value="independent">{t.independent}</option><option value="guided">{t.guided}</option></select>
   <Button variant="secondary" type="submit">{c.send}</Button>
  </form>:draft&&<><p>{c.volatile}</p><label htmlFor={prefix+'-copy'}>{c.copyDraft}</label><textarea id={prefix+'-copy'} readOnly value={draft}/></>}
 </section>;
}
