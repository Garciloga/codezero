"use client";
import {useEffect,useRef,useState} from 'react';
import {readingCopyFor} from '../../lib/localization/reading-checkpoint';
/** Account-owned reading marker. It never completes a lesson or changes a grade. */
export default function LessonCheckpoint({lessonId,initialPercent,locale}:{lessonId:number;initialPercent:number|null;locale:string}){
 const t=readingCopyFor(locale),started=useRef(false),busy=useRef(false);
 const [percent,setPercent]=useState(initialPercent??0),[saving,setSaving]=useState(false);
 const [message,setMessage]=useState(initialPercent===null?t.unavailable:initialPercent>0?t.restored:t.empty);
 async function saveReading(next:number){
  if(busy.current)return;busy.current=true;setSaving(true);
  try{
   const r=await fetch('/api/lessons/checkpoint',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({lesson_id:String(lessonId),reading_percent:String(next)})});
   const data=await r.json().catch(()=>null);
   if(!r.ok||!Number.isInteger(data?.saved_percent)||data.saved_percent<next||data.saved_percent>99)throw Error('NOT_SAVED');
   setPercent(data.saved_percent);setMessage(t.saved);
  }catch{setMessage(t.failed);}finally{busy.current=false;setSaving(false);}
 }
 useEffect(()=>{if(started.current||initialPercent===null)return;started.current=true;void saveReading(0);},[lessonId,initialPercent]);
 function resume(){const article=document.querySelector('[data-lesson-content]');if(!article)return;const box=article.getBoundingClientRect();window.scrollTo({top:Math.max(0,window.scrollY+box.top+box.height*percent/100-140),behavior:'instant'});}
 return <section className="card" aria-label={t.title} style={{marginTop:20}}>
  <h3>{t.title}</h3><p className="muted">{t.note}</p>
  <progress max={99} value={percent} aria-label={t.label}/><p>{t.label}: {percent}%</p>
  <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
   {percent>0&&<button type="button" className="btn secondary" onClick={resume}>{t.resume}</button>}
   {[25,50,75,99].map(value=><button key={value} className="btn secondary" type="button" disabled={saving||value<=percent} onClick={()=>void saveReading(value)}>{t.save} {value}%</button>)}
  </div><p role="status" aria-live="polite" className="muted">{saving?t.saving:message}</p>
 </section>;
}
