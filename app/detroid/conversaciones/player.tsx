'use client';
import {useEffect,useState} from 'react';
import type {SavedAttempt} from '../../../lib/prisma-conversation/attempts';
import type {ConversationView} from '../../../lib/prisma-conversation/model';
import type {ConversationCopy} from '../../../lib/localization/prisma-conversation';
import type {CompetencyKey} from '../../../lib/competency-matrix';
import type {Command} from '../../../lib/detroid/engine';
import styles from './page.module.css';

type Item={id:string;title:string;brief:string;cast:{name:string;role:keyof ConversationCopy['roles']}[]};
type Finished={metrics:Record<string,number>;positive:number;negative:number};
const fill=(s:string,...v:(string|number)[])=>s.replace(/\{(\d+)\}/g,(_,i)=>String(v[Number(i)]??''));
const sign=(n:number)=>n>0?'+'+n:String(n);

export default function ConversationPlayer({items,copy:t,names,locale,saveEnabled=false}:{items:Item[];copy:ConversationCopy;names:Record<CompetencyKey,string>;locale:string;saveEnabled?:boolean}){
 const [selected,setSelected]=useState(items[0]?.id??'');
 const [difficulty,setDifficulty]=useState<'guided'|'standard'>('guided');
 const [commands,setCommands]=useState<Command[]>([]);
 const [view,setView]=useState<ConversationView|null>(null);
 const [reply,setReply]=useState(''),[reason,setReason]=useState(''),[confidence,setConfidence]=useState(50);
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 const [attempts,setAttempts]=useState<Finished[]>([]);
 const [saved,setSaved]=useState<SavedAttempt[]>([]),[attemptId,setAttemptId]=useState<string|null>(null),[revision,setRevision]=useState(0),[saveMsg,setSaveMsg]=useState<string|null>(null),[picked,setPicked]=useState<string[]>([]);
 async function loadSaved(){if(!saveEnabled)return;try{const r=await fetch('/api/prisma/conversation/attempts',{cache:'no-store'});if(r.ok)setSaved(((await r.json()).attempts??[]) as SavedAttempt[]);}catch{}}
 useEffect(()=>{loadSaved();},[]);// eslint-disable-line react-hooks/exhaustive-deps
 async function persist(){
  setSaveMsg(null);
  try{const r=await fetch('/api/prisma/conversation/attempts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save',attemptId,revision,conversation:selected,difficulty,commands})});
   if(!r.ok)throw Error();const d=await r.json();setAttemptId(d.id);setRevision(d.revision);setSaveMsg(t.saved);loadSaved();}catch{setSaveMsg(t.saveError);}
 }
 async function remove(id:string){try{const r=await fetch('/api/prisma/conversation/attempts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'delete',attemptId:id})});if(r.ok){if(id===attemptId){setAttemptId(null);setRevision(0);}setPicked(p=>p.filter(x=>x!==id));loadSaved();}}catch{}}
 function resume(a:SavedAttempt){setSelected(a.conversation_id);setDifficulty(a.difficulty);setAttemptId(a.id);setRevision(a.revision);send(a.commands);}
 const savedPanel=saveEnabled&&<section className={styles.card} style={{gap:8}}>
  <b>{t.savedList}</b><small className={styles.muted}>{t.savedPrivacy}</small>
  {saved.length?<ul className={styles.issues}>{saved.map(a=><li key={a.id} className={styles.row}>
   {a.finished&&<input type="checkbox" aria-label={t.compareSaved} checked={picked.includes(a.id)} onChange={e=>setPicked(p=>e.target.checked?[...p,a.id].slice(-3):p.filter(x=>x!==a.id))}/>}
   <span>{items.find(i=>i.id===a.conversation_id)?.title??a.conversation_id} · {new Date(a.updated_at).toLocaleDateString(locale)} · {a.finished?t.completed:t.inProgress}</span>
   {!a.finished&&<button type="button" onClick={()=>resume(a)}>{t.resume}</button>}<button type="button" onClick={()=>remove(a.id)}>{t.remove}</button></li>)}</ul>:<p className={styles.muted}>{t.savedEmpty}</p>}
  {picked.length>=2&&<table className={styles.compare}><thead><tr><th/>{picked.map((id,i)=><th key={id}>{fill(t.attempt,i+1)}</th>)}</tr></thead>
   <tbody>{Object.keys(saved.find(a=>a.id===picked[0])?.metrics??{}).map(k=><tr key={k}><th>{t.metricNames[k]??k}</th>{picked.map(id=><td key={id}>{saved.find(a=>a.id===id)?.metrics[k]}</td>)}</tr>)}
    <tr><th>{t.strengths}</th>{picked.map(id=><td key={id}>{saved.find(a=>a.id===id)?.positive}</td>)}</tr><tr><th>{t.improve}</th>{picked.map(id=><td key={id}>{saved.find(a=>a.id===id)?.negative}</td>)}</tr></tbody></table>}
 </section>;
 async function send(next:Command[]){
  setBusy(true);setError(false);
  try{
   const res=await fetch('/api/prisma/conversation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({conversation:selected,locale,difficulty,commands:next})});
   if(!res.ok)throw Error('FAILED');
   const v=await res.json() as ConversationView;
   setCommands(next);setView(v);setReply('');setReason('');setConfidence(50);
   if(v.finished&&v.evaluation)setAttempts(a=>[...a,{metrics:v.metrics,positive:v.evaluation!.findings.reduce((n,f)=>n+f.positive.length,0),negative:v.evaluation!.findings.reduce((n,f)=>n+f.negative.length,0)}].slice(-3));
  }catch{setError(true);}finally{setBusy(false);}
 }
 function decide(e:React.FormEvent){
  e.preventDefault();if(!view?.current||!reply||reason.trim().length<10)return;
  send([...commands,{requestId:crypto.randomUUID().replace(/-/g,''),node:view.current.turn,choice:reply,reason:reason.trim().slice(0,4000),confidence,assistance:difficulty==='guided'?'guided':'independent'}]);
 }
 function restart(){setCommands([]);setView(null);setAttemptId(null);setRevision(0);setSaveMsg(null);}
 if(!view)return <section className={styles.setup}>
  <div className={styles.cards}>{items.map(i=><label key={i.id} className={styles.card} data-selected={i.id===selected}>
   <input type="radio" name="conversation" value={i.id} checked={i.id===selected} onChange={()=>setSelected(i.id)}/>
   <strong>{i.title}</strong><span>{i.brief}</span>
   <small>{i.cast.map(c=>`${c.name} · ${t.roles[c.role]}`).join(' — ')}</small></label>)}</div>
  <fieldset className={styles.difficulty}><legend>{t.difficulty}</legend>
   {(['guided','standard'] as const).map(d=><label key={d}><input type="radio" name="difficulty" checked={difficulty===d} onChange={()=>setDifficulty(d)}/>
    <span><b>{t[d]}</b> · {d==='guided'?t.guidedHint:t.standardHint}</span></label>)}</fieldset>
  {error&&<p role="alert" className={styles.alert}>{t.error}</p>}
  <button className="btn" disabled={busy||!selected} onClick={()=>send([])}>{busy?t.sending:t.start}</button>
  {savedPanel}
 </section>;
 return <section className={styles.stage}>
  <div className={styles.chat} aria-live="polite">
   <h2>{view.title}</h2><p className={styles.muted}>{view.brief}</p>
   {view.history.map(h=><div key={h.sequence} className={styles.exchange}>
    <p className={styles.them}><b>{h.speaker.name} · {t.roles[h.speaker.role]}</b>{h.line}</p>
    <p className={styles.me}><b>{t.you}</b>{h.reply}<small>{h.reason}</small></p>
    {Object.keys(h.changes).length>0&&<p className={styles.effect}>{t.consequence}: {Object.entries(h.changes).map(([k,v])=>`${t.metricNames[k]??k} ${sign(v)}`).join(' · ')}</p>}
    {h.delayed.map((d,i)=><p key={i} className={styles.delayed}>{t.delayed}: {d}</p>)}
   </div>)}
   {view.current&&<p className={styles.them}><b>{view.current.speaker.name} · {t.roles[view.current.speaker.role]}</b>{view.current.line}</p>}
   {view.current?.hint&&<p className={styles.hint}><b>{t.hint}:</b> {view.current.hint}</p>}
   {!view.finished&&view.current&&<form onSubmit={decide} className={styles.replyForm}>
    <fieldset><legend>{t.choose}</legend>{view.current.replies.map(r=><label key={r.id} className={styles.option} data-selected={reply===r.id}>
     <input type="radio" name="reply" value={r.id} checked={reply===r.id} onChange={()=>setReply(r.id)}/><span>{r.text}</span></label>)}</fieldset>
    <label>{t.reason}<textarea value={reason} onChange={e=>setReason(e.target.value)} minLength={10} maxLength={4000} required rows={2}/><small>{t.reasonHint}</small></label>
    <label>{t.confidence}<input type="range" min={0} max={100} value={confidence} onChange={e=>setConfidence(Number(e.target.value))}/><output>{confidence}</output></label>
    {error&&<p role="alert" className={styles.alert}>{t.error}</p>}
    <button className="btn" type="submit" disabled={busy||!reply||reason.trim().length<10}>{busy?t.sending:t.send}</button>
   </form>}
  </div>
  <aside className={styles.side}>
   <h3>{t.metrics}</h3>
   {saveEnabled&&commands.length>0&&<><button type="button" className="btn" onClick={persist} disabled={busy}>{t.save}</button>{saveMsg&&<p role="status" className={styles.muted}>{saveMsg}</p>}</>}
   <dl className={styles.metrics}>{Object.entries(view.metrics).map(([k,v])=><div key={k}><dt>{t.metricNames[k]??k}</dt><dd>{v}</dd></div>)}</dl>
   {view.finished&&view.evaluation&&<>
    <h3>{t.finished}</h3><p className={styles.muted}>{t.evaluation}</p>
    <h4>{t.strengths}</h4><ul>{view.evaluation.findings.filter(f=>f.positive.length).map(f=><li key={f.key}>{names[f.key]} <small>({fill(t.decisions,f.positive.join(', '))})</small></li>)}</ul>
    <h4>{t.improve}</h4><ul>{view.evaluation.findings.filter(f=>f.negative.length).map(f=><li key={f.key}>{names[f.key]} <small>({fill(t.decisions,f.negative.join(', '))})</small></li>)}</ul>
    <h4>{t.feedback}</h4><ol>{view.evaluation.feedback.map(f=><li key={f.sequence}>{f.text}</li>)}</ol>
    <h4>{t.compare}</h4>{attempts.length<2?<p className={styles.muted}>{t.noCompare}</p>:
     <table className={styles.compare}><thead><tr><th/>{attempts.map((_,i)=><th key={i}>{fill(t.attempt,i+1)}</th>)}</tr></thead>
      <tbody>{Object.keys(attempts[0].metrics).map(k=><tr key={k}><th>{t.metricNames[k]??k}</th>{attempts.map((a,i)=><td key={i}>{a.metrics[k]}</td>)}</tr>)}
       <tr><th>{t.strengths}</th>{attempts.map((a,i)=><td key={i}>{a.positive}</td>)}</tr><tr><th>{t.improve}</th>{attempts.map((a,i)=><td key={i}>{a.negative}</td>)}</tr></tbody></table>}
    <button className="btn" onClick={restart}>{t.retry}</button>
   </>}
   {savedPanel}
  </aside>
 </section>;
}
