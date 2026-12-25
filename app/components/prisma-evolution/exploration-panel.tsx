'use client';
import LocalizedClient from "../localization/client";
import {useState} from 'react';
import styles from './season-player.module.css';
import { Button, Select } from "../../ui";

type Choice={id:string;label:string};
type Exploration={chapterKey:string;asRole:string;node:{node:string;title:string;finished:boolean;choices:Choice[]};
 exclusiveChoices:{node:string;choices:string[]}[];original:{node:string;choice:string;label:string}[];explored:{node:string;choice:string;label:string}[];
 metricDelta:Record<string,number>|null};
type Command={requestId:string;node:string;choice:string;reason:string;confidence:number;assistance:'independent'};

const ROLE_LABEL:Record<string,string>={employee:'Empleado',team_leader:'Team Leader',admin:'Administrador'};
const METRIC_LABEL:Record<string,string>={trust:'Confianza',capacity:'Capacidad',budget:'Presupuesto',risk:'Riesgo',evidence:'Evidencia',team:'Equipo',margin:'Margen',quality:'Calidad'};
const REASON='Exploración desde otra perspectiva.';

/** Read-only: replays a finished chapter as another role. Nothing here is saved. */
export default function ExplorationPanel({attemptId,role,chapters}:{attemptId:string;role:string;chapters:{key:string;title:string}[]}){
 const others=Object.keys(ROLE_LABEL).filter(r=>r!==role);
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
 function pick(c:Choice){if(!result)return;run([...commands,{requestId:'x'+commands.length+'-'+c.id,node:result.node.node,choice:c.id,reason:REASON,confidence:50,assistance:'independent'}]);}
 const exclusive=new Set(result?.exclusiveChoices.find(x=>x.node===result.node.node)?.choices??[]);

 if(!chapters.length)return null;
 return <LocalizedClient><section className={styles.card} aria-labelledby="explore-title">
  <h2 id="explore-title" className={styles.title}>Explorar desde otro puesto</h2>
  <p className={styles.meta}>Rejuega un capítulo terminado con tu mismo historial y otra perspectiva. No se guarda ni cambia tu intento.</p>
  <Select label="Capítulo" className={styles.field} value={chapterKey} onChange={e=>{setChapterKey(e);setResult(null);setCommands([]);}} options={[...chapters.map((c) => ({ id: String(c.key), label: String(c.title) }))]} />
  <Select label="Perspectiva" className={styles.field} value={asRole} onChange={e=>{setAsRole(e);setResult(null);setCommands([]);}} options={[...others.map((r) => ({ id: String(r), label: String(ROLE_LABEL[r]) }))]} />
  {!result&&<Button disabled={busy||!chapterKey} onClick={()=>run([])}>Explorar</Button>}
  {result&&<div aria-live="polite">
   <p className={styles.meta}>Como {ROLE_LABEL[result.asRole]}</p>
   <h3 className={styles.title}>{result.node.title}</h3>
   {!result.node.finished&&<div className={styles.choices} role="group" aria-label="Opciones en exploración">
    {result.node.choices.map(c=><button key={c.id} type="button" className={styles.choice} disabled={busy} onClick={()=>pick(c)}>
     {c.label}{exclusive.has(c.id)&&<span className={styles.meta}> · solo visible para este puesto</span>}
    </button>)}
   </div>}
   {result.node.finished&&<>
    <p className={styles.meta}>Tu ruta original</p><ol className={styles.list}>{result.original.map(x=><li key={x.node}>{x.label}</li>)}</ol>
    <p className={styles.meta}>Tu ruta en exploración</p><ol className={styles.list}>{result.explored.map(x=><li key={x.node}>{x.label}</li>)}</ol>
    {result.metricDelta&&<ul className={styles.list}>{Object.entries(result.metricDelta).filter(([,v])=>v!==0).map(([k,v])=><li key={k}>{METRIC_LABEL[k]??k}: {v>0?'+':''}{v} frente a tu ruta</li>)}</ul>}
    {result.exclusiveChoices.length>0&&<p className={styles.meta}>Este puesto tenía {result.exclusiveChoices.reduce((n,x)=>n+x.choices.length,0)} opción(es) que tú no veías.</p>}
    <Button onClick={()=>{setResult(null);setCommands([]);}}>Explorar de nuevo</Button>
   </>}
  </div>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}
 </section></LocalizedClient>;
}
