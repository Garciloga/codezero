'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import LineIcon from './line-icon';

/** Compact, account-scoped orientation entry in the existing mobile profile menu. */
export default function OnboardingNavigation({userId}:{userId?:string}){
 const [welcomePending,setWelcomePending]=useState(false);
 useEffect(()=>{
  const refresh=()=>{
   if(!userId){setWelcomePending(false);return;}
   try{
    const saved=JSON.parse(localStorage.getItem('garciloga:welcome:v3:'+userId)??'null') as {completed?:boolean}|null;
    setWelcomePending(!saved?.completed);
   }catch{setWelcomePending(true);}
  };
  refresh();
  window.addEventListener('storage',refresh);
  window.addEventListener('garciloga:welcome:updated',refresh);
  return ()=>{window.removeEventListener('storage',refresh);window.removeEventListener('garciloga:welcome:updated',refresh);};
 },[userId]);
 return <section className="gx-onboarding-menu" aria-label="Orientación y primeros pasos">
  <span className="gx-onboarding-menu-heading">Tu orientación</span>
  {welcomePending&&<Link prefetch={false} href="/inicio?vista=alumno&guia=bienvenida" className="gx-onboarding-menu-pending">
   <LineIcon kind="task" size={20}/><span>Completar bienvenida</span><small className="gx-onboarding-pending-pill">Pendiente</small>
  </Link>}
  {!welcomePending&&<Link prefetch={false} href="/inicio?vista=alumno&guia=bienvenida" data-welcome-guide-link><LineIcon kind="task" size={20}/><span>Ver guía de bienvenida</span></Link>}
  <Link prefetch={false} href="/primeros-pasos"><LineIcon kind="route" size={20}/><span>Mi recorrido inicial</span></Link>
  <Link prefetch={false} href="/mi-diagnostico"><LineIcon kind="map" size={20}/><span>Mi punto de partida</span></Link>
 </section>;
}
