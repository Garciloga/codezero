'use client';
import {useEffect,useState} from 'react';
import type {CompetencyIntelligenceCopy} from '../../../lib/localization/competency-provenance';
import './competency-provenance.css';

export type RecommendationCard={id:string;activityKey:string;title:string;href:string;competencyName:string;reasonCodes:(keyof CompetencyIntelligenceCopy['recommendations']['reasons'])[];uncertainty:'low'|'medium'|'insufficient';requiresReview:boolean;languageNotice:boolean};
type Hidden=Record<string,{state:'dismissed'|'snoozed';until:string|null}>;
const WEEK=7*86400000;

/** G2 · Presentation of server-computed, already eligible suggestions. Dismiss/snooze
 * persist per device and, when C1 is enabled, on the server for the person only; they
 * never reach the organization, never assign and never change levels. */
export default function CompetencyRecommendations({items,storageKey,copy,lang,durable=false,organizationId=null}:{items:RecommendationCard[];storageKey:string;copy:CompetencyIntelligenceCopy['recommendations'];lang:string;durable?:boolean;organizationId?:string|null}){
 const [hidden,setHidden]=useState<Hidden>({});
 useEffect(()=>{try{const raw=localStorage.getItem(storageKey);if(raw)setHidden(JSON.parse(raw) as Hidden);}catch{/* Storage blocked: show every suggestion. */}},[storageKey]);
 const save=(next:Hidden)=>{setHidden(next);try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{/* Applies for this visit only. */}
  if(!durable)return;
  // C1: persist on the server too; a failed write keeps the per-device decision.
  const changed=Object.keys({...hidden,...next}).filter(id=>JSON.stringify(hidden[id])!==JSON.stringify(next[id]));
  for(const id of changed){const item=items.find(i=>i.id===id);if(!item)continue;const h=next[id];
   void fetch('/api/recommendation-controls',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({organizationId,activityKey:item.activityKey,
    state:h?h.state:'cleared',until:h?.until??null,requestId:crypto.randomUUID()})}).catch(()=>{});}
 };
 const now=Date.now();
 const visible=items.filter(i=>{const h=hidden[i.id];return !h||(h.state==='snoozed'&&h.until!==null&&Date.parse(h.until)<=now);});
 return <section className="competency-provenance" lang={lang} aria-labelledby="competency-recommendations-title">
  <h2 id="competency-recommendations-title">{copy.title}</h2><p>{copy.intro}</p>
  {visible.length?<ul>{visible.map(item=><li key={item.id}><article>
   <h3><a href={item.href}>{item.title}</a></h3><p>{item.competencyName}</p>
   <p><strong>{copy.why}:</strong> {item.reasonCodes.map(code=>copy.reasons[code]).join(' · ')}</p>
   <p>{copy.uncertaintyLabel}: {copy.uncertainty[item.uncertainty]}{item.requiresReview?' · '+copy.requiresReview:''}{item.languageNotice?' · '+copy.languageNotice:''}</p>
   <p><a className="gx-text-link" href={item.href}>{copy.open}</a>{' '}
    <button type="button" onClick={()=>save({...hidden,[item.id]:{state:'dismissed',until:null}})}>{copy.dismiss}</button>{' '}
    <button type="button" onClick={()=>save({...hidden,[item.id]:{state:'snoozed',until:new Date(Date.now()+WEEK).toISOString()}})}>{copy.snooze}</button></p>
  </article></li>)}</ul>:<p role="status">{copy.empty}</p>}
  {visible.length<items.length&&<button type="button" onClick={()=>save({})}>{copy.restore}</button>}
  <p><small>{copy.localOnly}</small></p>
 </section>;
}
