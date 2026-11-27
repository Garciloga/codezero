'use client';
import {useEffect,useRef,useState} from 'react';
import type {Locale} from '../../../lib/localization/shared';
import MissionReviewPanel from './mission-review-panel';
import type {CollaborationSummary} from '../../../lib/evolution/cooperative-mission';
import type {MissionCopy} from '../../../lib/localization/scenario-studio';
import styles from '../studio/page.module.css';
import { Button } from "../../ui";

type Org={id:string;name:string};
const fill=(s:string,...v:(string|number)[])=>s.replace(/\{(\d+)\}/g,(_,i)=>String(v[Number(i)]??''));
export default function MissionCollaboration({organizations,copy:t,labels,locale}:{organizations:Org[];copy:MissionCopy;locale:Locale;labels:{organization:string;team:string;metricNames:Record<string,string>}}){
 const [org,setOrg]=useState(organizations[0]?.id??''),[teams,setTeams]=useState<Org[]>([]),[team,setTeam]=useState(''),[assignment,setAssignment]=useState('');
 const [data,setData]=useState<CollaborationSummary|null>(null),[error,setError]=useState(false),[busy,setBusy]=useState(false);
 const requestId=useRef(0);
 const invalidate=()=>{requestId.current++;setData(null);setError(false);setBusy(false);};
 useEffect(()=>{setTeams([]);setTeam('');if(!org)return;const c=new AbortController();
  fetch('/api/detroid/management?'+new URLSearchParams({kind:'context',organizationId:org}),{cache:'no-store',credentials:'same-origin',signal:c.signal})
   .then(r=>r.ok?r.json():null).then(d=>{if(d&&Array.isArray(d.teams)){setTeams(d.teams);setTeam(d.teams[0]?.id??'');}}).catch(()=>{});return()=>c.abort();},[org]);
 async function load(e:React.FormEvent){e.preventDefault();const current=++requestId.current;setBusy(true);setError(false);setData(null);
  try{const r=await fetch('/api/detroid/management?'+new URLSearchParams({kind:'collaboration',organizationId:org,teamId:team,resourceId:assignment}),{cache:'no-store',credentials:'same-origin'});
   if(!r.ok)throw Error();const next=await r.json() as CollaborationSummary;if(current===requestId.current)setData(next);}catch{if(current===requestId.current)setError(true);}finally{if(current===requestId.current)setBusy(false);}}
 const metrics=(m:Record<string,number>)=>Object.keys(m).length?Object.entries(m).map(([k,v])=>`${labels.metricNames[k]??k} ${v>0?'+':''}${v}`).join(' · '):t.none;
 return <div className={styles.side}>
  <form className={`${styles.card} ${styles.fields}`} onSubmit={load}>
   <label>{labels.organization}<select value={org} onChange={e=>{invalidate();setOrg(e.target.value);}}>{organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
   <label>{labels.team}<select value={team} onChange={e=>{invalidate();setTeam(e.target.value);}} required>{teams.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
   <label>{t.assignment}<input value={assignment} onChange={e=>{invalidate();setAssignment(e.target.value.replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100));}} required/></label>
   <Button type="submit" disabled={busy||!team||!assignment}>{t.load}</Button>
  </form>
  {error&&<p role="alert" className={styles.alert}>{t.error}</p>}
  {data&&<>
   <MissionReviewPanel locale={locale} summary={data}/>
   <section className={styles.card}><dl className={styles.previewMetrics}><div><dt>{t.decisions}</dt><dd>{data.decisions}</dd></div><div><dt>{t.handoffs}</dt><dd>{data.handoffs}</dd></div></dl></section>
   <section className={styles.card}><h2>{t.roles}</h2><ul className={styles.issues}>{data.roles.map(r=><li key={r.role}><b>{r.role}</b> · {r.decisions} {t.decisions.toLowerCase()} · <small>{metrics(r.metricChanges)}</small></li>)}</ul>
    {data.silentRoles.length>0&&<p className={styles.muted}>{t.silent}: {data.silentRoles.join(', ')}</p>}</section>
   <section className={styles.card}><h2>{t.crossRole}</h2>{data.crossRole.length?<ul>{data.crossRole.map((c,i)=><li key={i}>{fill(t.crossRoleText,c.causeSequence,c.causeRole,c.surfacedAt,c.affectedRole)}</li>)}</ul>:<p className={styles.muted}>{t.none}</p>}</section>
   <section className={styles.card}><h2>{t.collective}</h2><p>{metrics(data.collective)}</p></section>
   <section className={styles.card}><h2>{t.replay}</h2><p className={styles.muted}>{t.replayHint}</p><a href={'/detroid/gestion?'+new URLSearchParams({kind:'team',organizationId:org,teamId:team,resourceId:assignment,version:'1'})}>{t.replay}</a></section>
  </>}
 </div>;
}
