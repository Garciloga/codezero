'use client';
import {useEffect,useState} from 'react';
import styles from './season-player.module.css';
import ExplorationPanel from './exploration-panel';
import {seasonCopy,type SeasonLocale} from './copy';

type Choice={id:string;label:string};
type View={attemptId:string;revision:number;role:string;finishedChapters:{key:string;title:string}[];finishedArc:boolean;upcomingMonths:number[];
 chapter:{key:string;order:number;of:number;title:string};
 node:{node:string;title:string;finished:boolean;choices:Choice[]};
 reflection?:{prompts:string[];lessons:string[];recommendation:string;upcoming:{month:number;summary:string}[]}|null;
 semester?:string[]|null;
 year?:string[]|null};

const KEY='prisma-season-attempt';
const ROLES=['employee','team_leader','admin'] as const;
const BANDS=['new','practiced','senior'] as const;
function readKey(){try{return localStorage.getItem(KEY);}catch{return null;}}
function writeKey(v:string|null){try{if(v)localStorage.setItem(KEY,v);else localStorage.removeItem(KEY);}catch{}}

async function call(init?:RequestInit,id?:string):Promise<View>{
 const res=await fetch('/api/prisma-evolution/season'+(id?'?id='+encodeURIComponent(id):''),{cache:'no-store',...init,headers:{'Content-Type':'application/json'}});
 const data=await res.json();if(!res.ok)throw Error(data.error??'SEASON_UNAVAILABLE');return data;
}

export default function SeasonPlayer({locale='es-MX'}:{locale?:SeasonLocale}){
 const t=seasonCopy(locale);
 const [view,setView]=useState<View|null>(null);
 const [reflection,setReflection]=useState<View['reflection']>(null);
 const [semester,setSemester]=useState<string[]|null>(null);
 const [year,setYear]=useState<string[]|null>(null);
 const [role,setRole]=useState('employee'),[band,setBand]=useState('practiced'),[consent,setConsent]=useState(false);
 const [choice,setChoice]=useState<string|null>(null),[reason,setReason]=useState(''),[confidence,setConfidence]=useState(60);
 const [busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);

 useEffect(()=>{const id=readKey();if(id)call(undefined,id).then(setView).catch(()=>writeKey(null));},[]);

 async function start(){
  setBusy(true);setError(null);
  try{const id='s'+crypto.randomUUID().replaceAll('-','');const v=await call({method:'POST',body:JSON.stringify({action:'start',id,role,experience:band,comparisonAuthorized:consent})});writeKey(id);setView(v);}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function decide(){
  if(!view||!choice)return;setBusy(true);setError(null);
  try{
   const command={requestId:'d'+view.revision+'-'+choice,node:view.node.node,choice,reason:reason.trim(),confidence,assistance:'independent'};
   const v=await call({method:'POST',body:JSON.stringify({action:'decide',id:view.attemptId,revision:view.revision,command})});
   setView(v);setReflection(v.reflection??null);if(v.semester)setSemester(v.semester);if(v.year)setYear(v.year);setChoice(null);setReason('');
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }

 if(!view)return <section className={styles.card} aria-labelledby="season-start">
  <h2 id="season-start" className={styles.title}>{t.start}</h2>
  <p className={styles.meta}>{t.startNote}</p>
  <label className={styles.field}>{t.perspective}<select value={role} onChange={e=>setRole(e.target.value)}>{ROLES.map(v=><option key={v} value={v}>{t.roles[v]}</option>)}</select></label>
  <label className={styles.field}>{t.experience}<select value={band} onChange={e=>setBand(e.target.value)}>{BANDS.map(v=><option key={v} value={v}>{t.bands[v]}</option>)}</select></label>
  <label className={styles.meta} style={{display:'flex',gap:'.5rem',marginTop:'.9rem'}}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t.consent}</label>
  <button className={styles.primary} disabled={busy} onClick={start}>{t.begin}</button>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
 </section>;

 const ready=!!choice&&reason.trim().length>=10;
 return <>
  {year&&<section className={styles.card} aria-label={t.yearLabel}>
   <h2 className={styles.title}>{t.yearTitle}</h2>
   <ul className={styles.list}>{year.map(o=><li key={o}>{o}</li>)}</ul>
  </section>}
  {semester&&<section className={styles.card} aria-label={t.semesterLabel}>
   <h2 className={styles.title}>{t.semesterTitle}</h2>
   <ul className={styles.list}>{semester.map(o=><li key={o}>{o}</li>)}</ul>
  </section>}
  {reflection&&<section className={styles.card} aria-label={t.reflectionLabel}>
   <h2 className={styles.title}>{t.reflection}</h2>
   {reflection.prompts.length>0&&<ul className={styles.list}>{reflection.prompts.map(p=><li key={p}>{p}</li>)}</ul>}
   {reflection.lessons.length>0&&<><p className={styles.meta}>{t.lessons}</p><ul className={styles.list}>{reflection.lessons.map(l=><li key={l}>{l}</li>)}</ul></>}
   <p><strong>{t.recommendation}</strong> {reflection.recommendation}</p>
   {reflection.upcoming.length>0&&<p className={styles.meta}>{t.mayReturn} {reflection.upcoming.map(u=>t.month+' '+u.month+' · '+u.summary).join(' — ')}</p>}
  </section>}
  <section className={styles.card} aria-live="polite">
   <p className={styles.meta}>{t.chapterOf(view.chapter.order,view.chapter.of)} · {view.chapter.title}</p>
   <h2 className={styles.title}>{view.node.title}</h2>
   {view.finishedArc?<button className={styles.primary} onClick={()=>{writeKey(null);setView(null);setReflection(null);}}>{t.newAttempt}</button>:<>
    <div className={styles.choices} role="group" aria-label={t.options}>
     {view.node.choices.map(c=><button key={c.id} type="button" className={styles.choice} aria-pressed={choice===c.id} onClick={()=>setChoice(c.id)}>{c.label}</button>)}
    </div>
    <label className={styles.field}>{t.why}<textarea rows={3} maxLength={4000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <label className={styles.field}>{t.confidence(confidence)}<input type="range" min={0} max={100} value={confidence} onChange={e=>setConfidence(Number(e.target.value))}/></label>
    <button className={styles.primary} disabled={!ready||busy} onClick={decide}>{t.decide}</button>
   </>}
   {error&&<p role="alert" className={styles.error}>{error}</p>}
  </section>
  <ExplorationPanel key={view.attemptId+':'+view.finishedChapters.length} attemptId={view.attemptId} role={view.role} chapters={view.finishedChapters} locale={locale}/>
 </>;
}
