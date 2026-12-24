"use client";
import {createContext,useCallback,useContext,useEffect,useMemo,useState,useSyncExternalStore,type ReactNode} from "react";
import {useLanguage} from "../components/localization/provider";
import {MOBILE_OPERATIONAL_QUERY} from "../../lib/mobile-operational-navigation";
import {greetingFor,horizonteCopy,sceneMode,sunAngle,type ClockPhase} from "../../lib/horizonte/scene";
import Scene from "./scene";
import s from "./horizonte.module.css";

export type StageReport={phase:ClockPhase;progress:number|null;big:string|null;label:string;detail:string|null};
export type StageVariant="inicio"|"dia";
const StageContext=createContext<{variant:StageVariant;report:(value:StageReport|null)=>void}|null>(null);
const subscribe=(change:()=>void)=>{const media=matchMedia(MOBILE_OPERATIONAL_QUERY);media.addEventListener("change",change);return ()=>media.removeEventListener("change",change);};
/** null fuera de Horizonte: quien lo use conserva su presentación habitual.
 * El teléfono se detecta aquí y no en el escenario: el reloj llega por streaming y se hidrata después. */
export function useHorizonte(){
 const stage=useContext(StageContext);
 const phone=useSyncExternalStore(subscribe,()=>matchMedia(MOBILE_OPERATIONAL_QUERY).matches,()=>false);
 return stage?{...stage,phone}:null;
}

/** Pantalla de entrada móvil de Horizonte. En escritorio no dibuja nada y sus hijos quedan como estaban. */
export default function HorizonteStage({name,organizationName=null,variant="inicio",children}:{name:string;organizationName?:string|null;variant?:StageVariant;children:ReactNode}){
 const {locale}=useLanguage();
 const t=horizonteCopy(locale);
 const [clock,setClock]=useState<StageReport|null>(null);
 // La hora se lee en el teléfono: el servidor puede estar en otra zona horaria.
 const [hour,setHour]=useState<number|null>(null);
 useEffect(()=>{const read=()=>setHour(new Date().getHours());read();const id=setInterval(read,60_000);return ()=>clearInterval(id);},[]);
 const report=useCallback((value:StageReport|null)=>setClock(value),[]);
 const context=useMemo(()=>({variant,report}),[variant,report]);
 const mode=sceneMode(clock?.phase??null,hour);
 return <StageContext.Provider value={context}>
  <div className={s.stage} data-hz-stage={variant} data-hz-mode={mode}>
   <div className={s.sky}>
    <Scene mode={mode} angle={sunAngle(mode,clock?.progress??null,hour)} low={variant==="dia"}/>
    <div className={s.front}>
     {variant==="dia"?<h1 className={s.title}>{t.day}</h1>:<h1 className={s.hello}>{greetingFor(t,clock?.phase??null,hour)}, <span translate="no">{name}</span></h1>}
     {organizationName&&!clock&&<p className={s.label} translate="no">{organizationName}</p>}
     {clock&&<>{variant==="inicio"&&clock.big&&<p className={s.big} aria-hidden="true">{clock.big}</p>}
      <p className={clock.big||variant==="dia"?s.label:s.labelLarge} role="status">{clock.label}</p>
      {variant==="inicio"&&clock.detail&&<p className={s.detail}>{clock.detail}</p>}</>}
    </div>
   </div>
   <div className={s.sheet}>{children}</div>
  </div>
 </StageContext.Provider>;
}
