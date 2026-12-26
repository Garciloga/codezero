"use client";
import {useState} from 'react';
import Link from 'next/link';
import LocalizedClient from './localization/client';
import { Button } from "../ui";

/** A time budget chooses an entry point, never marks a lesson complete. */
export default function FocusSession({routeHref,simulatorEnabled=false}:{routeHref:string;simulatorEnabled?:boolean}){
  const [minutes,setMinutes]=useState(10);
  const suggestion=minutes===5
    ?{title:'Prepara tu siguiente decisión',href:'/weekly-cases',action:'Elegir un caso'}
    :minutes===10
      ?{title:simulatorEnabled?'Practica una situación laboral':'Resuelve un caso práctico',href:simulatorEnabled?'/simulator':'/weekly-cases',action:'Empezar práctica'}
      :{title:'Avanza en tu ruta',href:routeHref,action:'Abrir mi ruta'};
  return <LocalizedClient><section className="gx-panel gx-focus" aria-labelledby="focus-title">
    <h2 id="focus-title">¿Cuánto tiempo tienes?</h2>
    <div className="gx-time-options" role="group" aria-label="Tiempo disponible">{[5,10,20].map(value=><Button variant="secondary" key={value} aria-pressed={minutes===value} onClick={()=>setMinutes(value)}>{value} min</Button>)}</div>
    <div className="gx-focus-suggestion" aria-live="polite"><h3>{suggestion.title}</h3><p>El tiempo es orientativo. Puedes continuar después.</p><Link prefetch={false} className="gx-text-link" href={suggestion.href}>{suggestion.action} <span aria-hidden="true">→</span></Link></div>
  </section></LocalizedClient>;
}
