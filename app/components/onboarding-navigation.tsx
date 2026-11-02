'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';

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
   <span>Completar bienvenida</span><small>Guía de 4 pasos</small>
  </Link>}
  <Link prefetch={false} href="/primeros-pasos">Mi recorrido inicial</Link>
  <Link prefetch={false} href="/mi-diagnostico">Mi punto de partida</Link>
 </section>;
}
