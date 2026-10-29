'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import styles from './orbit-welcome-wizard.module.css';

/** Optional 4-step device-only guidance. No server writes, biometric activation or push opt-in. */
const GOALS=[
 {id:'role',label:'Desarrollarme en mi puesto actual'},
 {id:'career',label:'Prepararme para una nueva posición'},
 {id:'team',label:'Fortalecer el trabajo de mi equipo'},
] as const;
type Goal=(typeof GOALS)[number]['id'];
type Saved={completed:boolean;goal:Goal|null};
const STEPS=['Bienvenida','Tu objetivo','Primera ruta','Recordatorios y seguridad'] as const;
export default function OrbitWelcomeWizard({userId}:{userId:string}){
 const key='garciloga:welcome:v3:'+userId;
 const [ready,setReady]=useState(false);
 const [open,setOpen]=useState(false);
 const [step,setStep]=useState(0);
 const [goal,setGoal]=useState<Goal|null>(null);
 useEffect(()=>{
  try{
   const value=JSON.parse(localStorage.getItem(key)??'null') as Saved|null;
   if(value&&GOALS.some(g=>g.id===value.goal))setGoal(value.goal);
   setOpen(!value?.completed);
  }catch{setOpen(true);}
  setReady(true);
 },[key]);
 const finish=()=>{
  try{localStorage.setItem(key,JSON.stringify({completed:true,goal} satisfies Saved));}catch{}
  setOpen(false);
 };
 if(!ready)return null;
 return <section className={styles.root} aria-label="Bienvenida personalizada de Garciloga">
  {!open?<button type="button" className={styles.reopen} onClick={()=>{setStep(0);setOpen(true);}}>Configurar mi experiencia</button>:
   <div className={styles.wizard}>
    <div className={styles.top}><span className={styles.eyebrow}>TU GARClLOGA · PRIMEROS PASOS</span><button type="button" className={styles.skip} onClick={finish}>Omitir por ahora</button></div>
    <div className={styles.progress} role="group" aria-label={'Paso '+(step+1)+' de '+STEPS.length}>
     {STEPS.map((label,i)=><span key={label} className={i<=step?styles.current:''} title={label}/>)}
    </div>
    <p className={styles.step}>Paso {step+1} de {STEPS.length} · {STEPS[step]}</p>
    {step===0&&<><h2>Tu futuro profesional empieza aquí</h2><p>Conoce las funciones esenciales sin menús complicados. Puedes configurar todo más adelante.</p></>}
    {step===1&&<><h2>¿Qué deseas desarrollar?</h2><fieldset className={styles.choices}><legend>Elige un objetivo personal</legend>{GOALS.map(item=><label key={item.id}><input type="radio" name={'goal-'+userId} value={item.id} checked={goal===item.id} onChange={()=>setGoal(item.id)}/>{item.label}</label>)}</fieldset><small>Se guarda solo en este dispositivo y no cambia tu plan, permisos ni asignaciones.</small></>}
    {step===2&&<><h2>Elige tu primera acción</h2><p>Puedes iniciar una ruta profesional, explorar un caso o revisar tu progreso.</p><div className={styles.links}><Link prefetch={false} href="/positions" onClick={finish}>Explorar rutas</Link><Link prefetch={false} href="/weekly-cases" onClick={finish}>Probar un reto</Link></div></>}
    {step===3&&<><h2>Personaliza tus recordatorios</h2><p>Configura tus avisos en Perfil. En Android, el Centro móvil dispone de opciones adicionales según los permisos y la versión instalada.</p><div className={styles.links}><Link prefetch={false} href="/profile" onClick={finish}>Preferencias de avisos</Link><Link prefetch={false} href="/mobile" onClick={finish}>Centro móvil</Link></div><small>La biometría y las notificaciones se activan únicamente desde sus controles correspondientes, con tu consentimiento.</small></>}
    <div className={styles.buttons}>
     {step>0&&<button type="button" className={styles.back} onClick={()=>setStep(s=>s-1)}>Anterior</button>}
     <button type="button" className={styles.next} onClick={()=>step===STEPS.length-1?finish():setStep(s=>s+1)}>{step===STEPS.length-1?'Terminar':'Continuar'}</button>
    </div>
   </div>}
 </section>;
}
