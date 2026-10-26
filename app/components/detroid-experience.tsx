'use client';
import {useEffect,useState} from 'react';
import type {AttemptJourney} from '../../lib/detroid/client';
import type {DetroidCopy} from '../../lib/localization/detroid';
import type {ExperienceCopy} from '../../lib/localization/detroid-experience';

/** Display-only widgets. No scores, progress totals, review verdicts or requests. */
export default function DetroidExperience({attempt,copy:t,labels,targets}:{attempt:AttemptJourney|null;copy:DetroidCopy;labels:ExperienceCopy;targets:{journey:string;decision:string;attempts:string}}){
 const [online,setOnline]=useState<boolean|null>(null);
 useEffect(()=>{
  const update=()=>setOnline(navigator.onLine);update();
  window.addEventListener('online',update);window.addEventListener('offline',update);
  return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
 },[]);
 return <div className="detroid-experience">
  <div className="detroid-connection" role="status" data-offline={online===false}>{online===null?labels.checking:online?labels.connection:labels.offline}</div>
  {attempt&&<div className="detroid-widgets">
   <article><h2>{labels.campaign}</h2><p>{t.heading}</p><p>{t.journey.simulated}: <strong>{attempt.company}</strong></p></article>
   <article><p><strong>{attempt.finished?t.complete:t.decision}</strong></p><p>{attempt.nodes.find(node=>node.id===attempt.current)?.title}</p>{attempt.finished&&<p>{t.review}</p>}</article>
  </div>}
  <nav className="detroid-shortcuts" aria-label={labels.navigation}>
   <a href={'#'+targets.attempts}>{t.attempts.title}</a>
   {attempt&&<><a href={'#'+targets.journey}>{t.journey.title}</a><a href={'#'+targets.decision}>{attempt.finished?t.complete:t.decision}</a></>}
  </nav>
 </div>;
}
