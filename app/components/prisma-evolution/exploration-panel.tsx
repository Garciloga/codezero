'use client';
import {useState} from 'react';
import styles from './season-player.module.css';
import {seasonCopy,type SeasonLocale} from './copy';

type Choice={id:string;label:string};
type Exploration={chapterKey:string;asRole:string;node:{node:string;title:string;finished:boolean;choices:Choice[]};
 exclusiveChoices:{node:string;choices:string[]}[];original:{node:string;choice:string;label:string}[];explored:{node:string;choice:string;label:string}[];
 metricDelta:Record<string,number>|null};
type Command={requestId:string;node:string;choice:string;reason:string;confidence:number;assistance:'independent'};

const ROLE_IDS=['employee','team_leader','admin'];

/** Read-only: replays a finished chapter as another role. Nothing here is saved. */
export default function ExplorationPanel({attemptId,role,chapters,locale='es-MX'}:{attemptId:string;role:string;chapters:{key:string;title:string}[];locale?:SeasonLocale}){
 const t=seasonCopy(locale);
 const others=ROLE_IDS.filter(r=>r!==role);
 const [chapterKey,setChapterKey]=useState(chapters.at(-1)?.key??'');
 const [asRole,setAsRole]=useState(others[0]);
 const [commands,setCommands]=useState<Command[]>([]);
 const [result,setResult]=useState<Exploration|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);

 async function run(next:Command[]){
  setBusy(true);setError(null);
  try{
   const res=await fetch('/api/prisma-evolution/season',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'explore',id:attemptId,chapterKey,asRole,commands:next})});
   const data=await res.json();if(!res.ok)throw Error(data.error??'SEASON_UNAVAILABLE');
   setCommands(next);setResult(data);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 function pick(c:Choice){if(!result)return;run([...commands,{requestId:'x'+commands.length+'-'+c.id,node:result.node.node,choice:c.id,reason:t.exploreReason,confidence:50,assistance:'independent'}]);}
 const exclusive=new Set(result?.exclusiveChoices.find(x=>x.node===result.node.node)?.choices??[]);

 if(!chapters.length)return null;
 return <section className={styles.card} aria-labelledby="explore-title">
  <h2 id="explore-title" className={styles.title}>{t.exploreTitle}</h2>
  <p className={styles.meta}>{t.exploreNote}</p>
  <label className={styles.field}>{t.chapter}<select value={chapterKey} onChange={e=>{setChapterKey(e.target.value);setResult(null);setCommands([]);}}>{chapters.map(c=><option key={c.key} value={c.key}>{c.title}</option>)}</select></label>
  <label className={styles.field}>{t.perspective}<select value={asRole} onChange={e=>{setAsRole(e.target.value);setResult(null);setCommands([]);}}>{others.map(r=><option key={r} value={r}>{t.roles[r]}</option>)}</select></label>
  {!result&&<button className={styles.primary} disabled={busy||!chapterKey} onClick={()=>run([])}>{t.explore}</button>}
  {result&&<div aria-live="polite">
   <p className={styles.meta}>{t.asRole(t.roles[result.asRole])}</p>
   <h3 className={styles.title}>{result.node.title}</h3>
   {!result.node.finished&&<div className={styles.choices} role="group" aria-label={t.exploreOptions}>
    {result.node.choices.map(c=><button key={c.id} type="button" className={styles.choice} disabled={busy} onClick={()=>pick(c)}>
     {c.label}{exclusive.has(c.id)&&<span className={styles.meta}>{t.onlyThisRole}</span>}
    </button>)}
   </div>}
   {result.node.finished&&<>
    <p className={styles.meta}>{t.originalRoute}</p><ol className={styles.list}>{result.original.map(x=><li key={x.node}>{x.label}</li>)}</ol>
    <p className={styles.meta}>{t.exploredRoute}</p><ol className={styles.list}>{result.explored.map(x=><li key={x.node}>{x.label}</li>)}</ol>
    {result.metricDelta&&<ul className={styles.list}>{Object.entries(result.metricDelta).filter(([,v])=>v!==0).map(([k,v])=><li key={k}>{t.metrics[k]??k}: {v>0?'+':''}{v} {t.vsYours}</li>)}</ul>}
    {result.exclusiveChoices.length>0&&<p className={styles.meta}>{t.hiddenOptions(result.exclusiveChoices.reduce((n,x)=>n+x.choices.length,0))}</p>}
    <button className={styles.primary} onClick={()=>{setResult(null);setCommands([]);}}>{t.exploreAgain}</button>
   </>}
  </div>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}
 </section>;
}
