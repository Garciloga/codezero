"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
import Link from "next/link";
import LineIcon from "../components/line-icon";
import {useLanguage} from "../components/localization/provider";
import {LANGUAGE_TAGS} from "../../lib/localization/shared";
import {clockHm,clockHms,clockShort,daySegments,horizonteCopy,shiftProgress,type ClockPhase,type DayEvent,type HorizonteCopy} from "../../lib/horizonte/scene";
import {useHorizonte} from "./stage";
import s from "./horizonte.module.css";

export type ClockAction={label:keyof HorizonteCopy;icon:string;onPress:()=>void;disabled?:boolean};
type Shift={startUtc:string;endUtc:string};

/** Presentación móvil del reloj. No registra marcas ni decide permisos: solo llama a las acciones que recibe. */
export default function HorizonteClock({phase,meal=false,ready=true,busy,todaySeconds,stretchSeconds=null,breakSeconds=null,shift=null,timezone,events,week=null,exactDay=true,primary,secondary=[],notes,links,children}:{
 phase:"off"|"work"|"break"|"done";meal?:boolean;ready?:boolean;busy:boolean;
 todaySeconds:number|null;stretchSeconds?:number|null;breakSeconds?:number|null;
 shift?:Shift|null;timezone?:string;events:DayEvent[];week?:{workedMinutes:number;overtimeMinutes:number;targetMinutes?:number}|null;
 /** false cuando las marcas no bastan para dibujar los tramos sin inventar pausas. */
 exactDay?:boolean;
 primary:ClockAction[];secondary?:ClockAction[];notes?:ReactNode;links:{href:string;label:keyof HorizonteCopy;icon:string}[];children?:ReactNode;
}){
 const {locale}=useLanguage(),t=horizonteCopy(locale),stage=useHorizonte();
 const [now,setNow]=useState<number|null>(null);
 useEffect(()=>{setNow(Date.now());const id=setInterval(()=>setNow(Date.now()),30_000);return ()=>clearInterval(id);},[]);
 // El servidor cierra la sesión al salir: se recuerda para despedir a la persona, no para calcular horas.
 const wasOpen=useRef(false);
 const [left,setLeft]=useState(false);
 useEffect(()=>{if(phase==="work"||phase==="break"){wasOpen.current=true;setLeft(false);}else if(ready&&wasOpen.current)setLeft(true);},[phase,ready]);
 const shown:ClockPhase=phase==="off"&&left?"done":phase;
 const time=(value:string|number)=>new Date(value).toLocaleTimeString(LANGUAGE_TAGS[locale],{hour:"numeric",minute:"2-digit",timeZone:timezone});
 const open=shown==="work"||shown==="break";
 const shiftText=shift?time(shift.startUtc)+" – "+time(shift.endUtc):null;
 const status=!ready?t.loading:shown==="work"?t.work:shown==="break"?(meal?t.meal:t.rest):shown==="done"?t.ended:t.off;
 const big=!ready||!open?null:shown==="break"&&breakSeconds!==null?clockShort(breakSeconds):todaySeconds!==null?clockHm(todaySeconds):null;
 const detail=!ready?null:shown==="work"?(stretchSeconds!==null?t.payable+'\n'+t.stretch+' '+clockHms(stretchSeconds):t.payable)
  :shown==="break"?(todaySeconds!==null?`${t.payable}: ${clockHm(todaySeconds)} h`:null)
  :shown==="off"&&shiftText?`${t.next}: ${shiftText}`:null;
 const progress=open&&now!==null?shiftProgress(shift,now):null;
 const report=stage?.report;
 useEffect(()=>{report?.({phase:shown,progress,big,label:status,detail});},[report,shown,progress,big,status,detail]);
 useEffect(()=>()=>report?.(null),[report]);
 const dayView=stage?.variant==="dia";
 const segments=now!==null&&open&&exactDay?daySegments(events,shift?.endUtc,now):[];
 const names:Record<string,string>={CLOCK_IN:t.in,BREAK_START:t.pauseStart,BREAK_END:t.pauseEnd,CLOCK_OUT:t.out};
 const button=(a:ClockAction,main:boolean)=><button key={a.label} type="button" className={main?s.primary:s.secondary} disabled={busy||a.disabled} onClick={a.onPress}><LineIcon kind={a.icon} size={20}/><span>{t[a.label]}</span></button>;
 return <section className={s.clock} data-hz-phase={shown} aria-label={t.day} aria-busy={busy}>
  {dayView&&ready&&todaySeconds!==null&&(open||todaySeconds>0)&&<div className={s.total}>
   <strong>{clockHm(todaySeconds)} h</strong><span>{open&&shift&&now!==null&&Date.parse(shift.endUtc)>now?`${t.shiftEnds} ${time(shift.endUtc)}`:t.payable}</span></div>}
  {dayView&&ready&&!open&&shiftText&&<p className={s.muted}>{t.next}: {shiftText}</p>}
  {dayView&&segments.length>0&&<><div className={s.bar} role="img" aria-label={t.bar}>{segments.map(x=><span key={x.kind+x.from} data-kind={x.kind} style={{flexGrow:x.to-x.from}}/>)}</div>
   <ul className={s.legend} aria-hidden="true">{(["work","break","left"] as const).filter(k=>segments.some(x=>x.kind===k)).map(k=><li key={k} data-kind={k}>{k==="work"?t.barWork:k==="break"?t.barBreak:t.barLeft}</li>)}</ul></>}
  <div className={s.actions} data-count={primary.length+secondary.length}>{primary.map(a=>button(a,true))}{secondary.map(a=>button(a,false))}</div>
  {notes&&<div className={s.notes}>{notes}</div>}
  {children}
  {dayView&&<>
   <h2 className={s.h2}>{t.marks}</h2>
   {events.length?<ol className={s.marks}>{events.slice(-6).map((e,i)=><li key={i}><span>{names[e.type]??e.type}</span><time dateTime={e.at}>{time(e.at)}</time></li>)}</ol>:<p className={s.muted}>{t.noMarks}</p>}
   {week&&<><div className={s.weekHead}><h2 className={s.h2}>{t.week}</h2><span>{clockHm(week.workedMinutes*60)}{week.targetMinutes?` ${t.of} ${clockHm(week.targetMinutes*60)}`:""} h</span></div>
    {!!week.targetMinutes&&<div className={s.track} aria-hidden="true"><span style={{width:Math.min(100,week.workedMinutes/week.targetMinutes*100)+"%"}}/></div>}
    <p className={s.muted}>{t.weekNote}{week.overtimeMinutes>0?` ${t.extra}: ${clockHm(week.overtimeMinutes*60)} h.`:""}</p></>}
  </>}
  <nav className={s.links} aria-label={t.links}>{links.map(l=><Link prefetch={false} key={l.label} href={l.href}><LineIcon kind={l.icon} size={20}/><span>{t[l.label]}</span></Link>)}</nav>
 </section>;
}
