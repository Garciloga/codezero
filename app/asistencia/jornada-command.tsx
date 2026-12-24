"use client";
import {useEffect,useState,type ReactNode} from "react";
import LineIcon from "../components/line-icon";
import s from "./asistencia.module.css";
import {useLanguage} from "../components/localization/provider";
import {clockPanelText,clockTimeLocale} from "../../lib/horizonte/clock-panel";

type Shift={startUtc:string;endUtc:string};
type EventItem={label:string;at:string};
const stamp=(value:string,locale:string,timezone?:string)=>new Date(value).toLocaleTimeString(clockTimeLocale(locale),{hour:"2-digit",minute:"2-digit",timeZone:timezone});
const valid=(value:string)=>Number.isFinite(Date.parse(value));

export function JornadaTimeline({shift,events=[],timezone}:{shift?:Shift|null;events?:EventItem[];timezone?:string}){
 const {locale}=useLanguage(),t=clockPanelText(locale);
 const [now,setNow]=useState<number|null>(null);
 useEffect(()=>{setNow(Date.now());const id=setInterval(()=>setNow(Date.now()),30_000);return()=>clearInterval(id)},[]);
 const start=shift?Date.parse(shift.startUtc):NaN,end=shift?Date.parse(shift.endUtc):NaN;
 const hasShift=Number.isFinite(start)&&Number.isFinite(end)&&end>start;
 const percent=hasShift&&now!==null?Math.min(100,Math.max(0,(now-start)/(end-start)*100)):null;
 const marks=events.filter(x=>valid(x.at));
 return <div className={s.commandTimeline}>
  <div className={s.commandCardHeading}><LineIcon kind="attendance-overview" size={20}/><strong>{hasShift?t("Turno asignado"):t("Actividad registrada")}</strong></div>
  {hasShift&&shift?<><p className={s.commandValue}>{stamp(shift.startUtc,locale,timezone)} – {stamp(shift.endUtc,locale,timezone)}</p>
   {percent!==null&&<><div className={s.commandProgress} role="progressbar" aria-label={t("Avance del horario asignado")} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}><span style={{width:percent+"%"}}/></div><p className={s.commandScale}><span>{t("Inicio previsto")}</span><span>{t("{x}% del horario",{x:Math.round(percent)})}</span><span>{t("Fin previsto")}</span></p></>}
   <p className={s.commandMuted}>{timezone?t("Zona horaria: {x}.",{x:timezone}):t("Horario local del dispositivo.")} {t("El avance del turno no equivale a horas trabajadas.")}</p></>:
   marks.length?<JornadaEvents events={marks} timezone={timezone}/>:<p className={s.commandMuted}>{t("No hay un horario asignado o marcas disponibles para mostrar.")}</p>}
 </div>
}

export function JornadaBento({children}:{children:ReactNode}){
 return <div className={s.commandBento}>{children}</div>
}

export function JornadaTile({title,icon,children}:{title:string;icon:string;children:ReactNode}){
 return <section className={s.commandTile}><h3 className={s.commandCardHeading}><LineIcon kind={icon} size={20}/>{title}</h3>{children}</section>
}

export function JornadaEvents({events,timezone}:{events:EventItem[];timezone?:string}){
 const {locale}=useLanguage();
 return <ol className={s.commandEvents}>{events.filter(x=>valid(x.at)).map((event,i)=><li key={i}><span>{stamp(event.at,locale,timezone)}</span><strong>{event.label}</strong></li>)}</ol>
}
export function JornadaWeek({workedMinutes,targetMinutes,overtimeMinutes}:{workedMinutes:number;targetMinutes?:number;overtimeMinutes:number}){
 const t=clockPanelText(useLanguage().locale);
 const fmt=(n:number)=>Math.floor(n/60)+" h "+String(n%60).padStart(2,"0")+" min";
 const progress=targetMinutes&&targetMinutes>0?Math.min(100,Math.max(0,workedMinutes/targetMinutes*100)):null;
 return <>
  <p className={s.commandValue}>{fmt(workedMinutes)}</p>
  {progress!==null&&<><div className={s.commandProgress} role="progressbar" aria-label={t("Horas calculadas hasta ayer frente a objetivo semanal")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><span style={{width:progress+"%"}}/></div><p className={s.commandMuted}>{t("Objetivo semanal: {x} · {y}%",{x:fmt(targetMinutes!),y:Math.round(progress)})}</p></>}
  <p className={s.commandMuted}>{t("Días anteriores de esta semana, sin sumar la jornada de hoy. Tiempo extra calculado: {x}.",{x:fmt(overtimeMinutes)})}</p>
 </>
}
