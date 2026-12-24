'use client';
import LocalizedClient from "./localization/client";
import {useState} from 'react';
import styles from './orbit-milestone-feedback.module.css';
import { Button } from "../ui";
/** An acknowledged, real event only. No points, invented streak, or automatic certification. */
export default function OrbitMilestoneFeedback({kind}:{kind:'submitted'|'approved'}){
 const [celebrate,setCelebrate]=useState(false);
 const approved=kind==='approved';
 const activate=()=>{
  setCelebrate(true);
  if(typeof window!=='undefined'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
   try{navigator.vibrate?.(28);}catch{/* Unsupported devices are normal. */}
  }
 };
 return <LocalizedClient><section className={styles.banner} aria-label={approved?'Actividad aprobada':'Actividad registrada'} data-celebrate={celebrate}>
  <div className={styles.icon} aria-hidden="true">✓</div>
  <div><strong>{approved?'¡Actividad aprobada!':'Entrega registrada correctamente'}</strong><p>{approved?'Tu resultado ya aparece en la ruta. Revisa las condiciones antes de solicitar un certificado.':'Conserva tu trabajo. El envío no equivale a validación de competencias ni certificación.'}</p></div>
  <Button variant="secondary" onClick={activate} aria-label="Celebrar este avance" disabled={celebrate}>{celebrate?'¡Buen avance!':'Celebrar avance'}</Button>
  {celebrate&&<span className={styles.sparkle} aria-hidden="true">✦ ✧ ✦</span>}
 </section></LocalizedClient>;
}
