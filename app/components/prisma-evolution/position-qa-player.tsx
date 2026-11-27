'use client';
import {useEffect,useState} from 'react';
import CausalGraphView from './causal-graph-view';
import PositionChronologyPanel from './position-chronology';
import PositionComplementaryPanel from './position-complementary';
import type {PositionChronology} from '../../../lib/prisma-evolution/position-content/chronology.ts';
import type {ComplementaryPersonalChronology} from '../../../lib/prisma-evolution/position-content/complementary-history.ts';
import styles from './season-player.module.css';
import { Button, Checkbox, TextArea } from "../../ui";

type Position = {key:string;label:string};
type Choice = {id:string;label:string};
type PositionView = {
  attemptId:string;revision:number;position:string;role:string;finishedArc:boolean;
  chapter:{key:string;order:number;of:number;title:string};
  node:{node:string;title:string;finished:boolean;choices:Choice[]};
  reflection?:{prompts:string[];lessons:string[];recommendation:string}|null;
  semester?:readonly string[]|null;year?:readonly string[]|null;
};
const API = '/api/prisma-evolution/positions-qa';
const STORAGE_KEY = 'garciloga-prisma-position-qa-attempt';
const PERSPECTIVES = [{value:'employee',label:'Participante'},{value:'team_leader',label:'Líder de equipo'},{value:'admin',label:'Administrador'}];
const LEVELS = [{value:'new',label:'Inicio'},{value:'practiced',label:'Con experiencia'},{value:'senior',label:'Experiencia amplia'}];

async function request(id:string,init?:RequestInit):Promise<PositionView> {
  const res = await fetch(API+(init ? '' : '?id='+encodeURIComponent(id)),{
    cache:'no-store',...init,headers:{'Content-Type':'application/json'},
  });
  const data:unknown = await res.json();
  if (!res.ok) throw new Error((data as {error?:string}).error ?? 'SEASON_UNAVAILABLE');
  return data as PositionView;
}
function storedId():string|null {try {return localStorage.getItem(STORAGE_KEY);} catch{return null;}}
function saveId(value:string|null) {try{if(value)localStorage.setItem(STORAGE_KEY,value);else localStorage.removeItem(STORAGE_KEY);}catch{}}

export default function PositionQaPlayer({positions}:{positions:readonly Position[]}) {
  const [current,setCurrent] = useState<PositionView|null>(null);
  const [position,setPosition] = useState(positions[0]?.key??'');
  const [role,setRole] = useState('employee');
  const [experience,setExperience] = useState('practiced');
  const [consent,setConsent] = useState(false);
  const [selected,setSelected] = useState<string|null>(null);
  const [reason,setReason] = useState('');
  const [confidence,setConfidence] = useState(60);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<string|null>(null);
  const [history,setHistory] = useState<PositionChronology|null>(null);
  const [complementary,setComplementary] = useState<(ComplementaryPersonalChronology & {legacyAttemptFound:boolean})|null>(null);
  const [panel,setPanel] = useState<'complete'|'months'|'graph'|'specialistGraph'>('complete');

  useEffect(()=>{
    const id = storedId();
    if (!id) return;
    let mounted = true;
    request(id).then(view=>{if(mounted)setCurrent(view);})
      .catch(()=>{if(mounted)saveId(null);});
    return ()=>{mounted=false;};
  },[]);

  useEffect(()=>{
    if(!current) {setHistory(null);setComplementary(null);return;}
    let mounted=true;
    fetch(API+'?id='+encodeURIComponent(current.attemptId)+'&view=chronology',{cache:'no-store'})
      .then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error??'HISTORY_UNAVAILABLE');return data as PositionChronology;})
      .then(data=>{if(mounted){setHistory(data);setError(null);}})
      .catch(err=>{if(mounted)setError((err as Error).message);});
    fetch(API+'?id='+encodeURIComponent(current.attemptId)+'&view=complementary',{cache:'no-store'})
      .then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error??'COMPLEMENTARY_HISTORY_UNAVAILABLE');return data as ComplementaryPersonalChronology & {legacyAttemptFound:boolean};})
      .then(data=>{if(mounted)setComplementary(data);})
      .catch(err=>{if(mounted)setError((err as Error).message);});
    return ()=>{mounted=false;};
  },[current?.attemptId,current?.revision]);

  async function start(){
    if(!position)return;
    setBusy(true);setError(null);
    try {
      const id='pz_'+crypto.randomUUID().replaceAll('-','');
      const next=await request(id,{method:'POST',body:JSON.stringify({
        action:'start',id,position,role,experience,comparisonAuthorized:consent,
      })});
      saveId(id);setHistory(null);setComplementary(null);setCurrent(next);setPanel('complete');
    } catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }

  async function decide() {
    if(!current||!selected||reason.trim().length<10)return;
    setBusy(true);setError(null);
    try {
      const next=await request(current.attemptId,{method:'POST',body:JSON.stringify({
        action:'decide',id:current.attemptId,revision:current.revision,
        command:{
          requestId:'p'+current.revision+'-'+selected,
          node:current.node.node,choice:selected,reason:reason.trim(),confidence,
          assistance:'independent',
        },
      })});
      setCurrent(next);setSelected(null);setReason('');
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }

  function reset() {saveId(null);setCurrent(null);setHistory(null);setComplementary(null);setSelected(null);setReason('');setError(null);}

  if (!current) return <section className={styles.card} aria-labelledby="prisma-qa-start">
    <p className={styles.meta}>Laboratorio privado · Contenido DRAFT · Datos de práctica</p>
    <h2 className={styles.title} id="prisma-qa-start">Elige un árbol profesional</h2>
    <p className={styles.meta}>Esta selección inicia una simulación de aprendizaje; no cambia tu cargo ni tus permisos de Garciloga.</p>
    <label className={styles.field}>Posición profesional
      <select value={position} onChange={e=>setPosition(e.target.value)}>
        {positions.map(row=><option key={row.key} value={row.key}>{row.label}</option>)}
      </select>
    </label>
    <label className={styles.field}>Perspectiva narrativa
      <select value={role} onChange={e=>setRole(e.target.value)}>
        {PERSPECTIVES.map(row=><option key={row.value} value={row.value}>{row.label}</option>)}
      </select>
    </label>
    <label className={styles.field}>Experiencia simulada
      <select value={experience} onChange={e=>setExperience(e.target.value)}>
        {LEVELS.map(row=><option key={row.value} value={row.value}>{row.label}</option>)}
      </select>
    </label>
    <Checkbox className={styles.field} isSelected={consent} onChange={e=>setConsent(e)}>Permitir comparar únicamente mis propios intentos.</Checkbox>
    <button className={styles.primary} type="button" disabled={busy||!position} onClick={start}>
      {busy?'Guardando…':'Iniciar recorrido en QA'}
    </button>
    {error&&<p role="alert" className={styles.error}>{error}</p>}
  </section>;

  return <>
    <section className={styles.card}>
      <p className={styles.meta}>Prisma Evolution 2.0 · QA interno · {positions.find(row=>row.key===current.position)?.label??current.position}</p>
      <h2 className={styles.title}>Capítulo {current.chapter.order} de {current.chapter.of} · {current.chapter.title}</h2>
      <p className={styles.meta}>La especialidad contiene 36 capítulos; el núcleo transversal conserva otros 36. Ambos se muestran como un recorrido complementario de 72. Los datos permanecen en QA.</p>
      <Button variant="secondary" onClick={reset}>Cambiar de recorrido / Nuevo intento</Button>
    </section>
    {current.reflection&&<section className={styles.card}>
      <h3 className={styles.title}>Reflexión</h3>
      <p>{current.reflection.recommendation}</p>
      <ul className={styles.list}>{current.reflection.prompts.map((prompt,i)=><li key={i}>{prompt}</li>)}</ul>
    </section>}
    {current.semester&&<section className={styles.card}><h3>Revisión semestral</h3>
      <ul className={styles.list}>{current.semester.map((line,i)=><li key={i}>{line}</li>)}</ul></section>}
    {current.year&&<section className={styles.card}><h3>Revisión del año</h3>
      <ul className={styles.list}>{current.year.map((line,i)=><li key={i}>{line}</li>)}</ul></section>}
    <section className={styles.card} aria-live="polite">
      <h3 className={styles.title}>{current.finishedArc?'Trayectoria anual completada':current.node.title}</h3>
      {current.finishedArc?<p>Completaste los 36 capítulos de tu especialidad. La vista combinada mostrará también el núcleo transversal, hasta completar 72.</p>:<>
        <div role="group" aria-label="Opciones de decisión" className={styles.choices}>
          {current.node.choices.map(option=><button type="button" key={option.id} className={styles.choice}
            aria-pressed={selected===option.id} onClick={()=>setSelected(option.id)}>{option.label}</button>)}
        </div>
        <TextArea label="Justifica tu decisión (mínimo 10 caracteres)" className={styles.field} maxLength={4000} value={reason} onChange={e=>setReason(e)} rows={3} />
        <label className={styles.field}>Confianza: {confidence} %
          <input type="range" min={0} max={100} value={confidence} onChange={e=>setConfidence(Number(e.target.value))}/>
        </label>
        <button type="button" className={styles.primary} disabled={busy||!selected||reason.trim().length<10} onClick={decide}>
          {busy?'Registrando…':'Confirmar decisión'}
        </button>
      </>}
      {error&&<p role="alert" className={styles.error}>{error}</p>}
    </section>
    <section aria-label="Consultar mi historial" className={styles.card}>
      <div role="group" aria-label="Modo de historial" className={styles.choices}>
        <Button variant="secondary" onClick={()=>setPanel('complete')} aria-pressed={panel==='complete'}>Recorrido completo · 72</Button>
        <Button variant="secondary" onClick={()=>setPanel('months')} aria-pressed={panel==='months'}>Solo especialidad · 36</Button>
        <Button variant="secondary" onClick={()=>setPanel('graph')} aria-pressed={panel==='graph'}>Árbol causal conjunto · 72</Button>
        <Button variant="secondary" onClick={()=>setPanel('specialistGraph')} aria-pressed={panel==='specialistGraph'}>Solo árbol del puesto</Button>
      </div>
      {panel==='complete' ? (complementary?<PositionComplementaryPanel data={complementary}/>:<p aria-busy="true">Reconstruyendo las dos trayectorias…</p>)
        : panel==='months' ? (history?<PositionChronologyPanel history={history}/>:<p aria-busy="true">Reconstruyendo historial…</p>)
        : panel==='graph' ? <CausalGraphView attemptId={current.attemptId} revision={current.revision} apiPath={API} graphView="complementary"/>
        : <CausalGraphView attemptId={current.attemptId} revision={current.revision} apiPath={API}/>}
    </section>
  </>;
}
