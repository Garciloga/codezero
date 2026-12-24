'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import LineIcon from '../components/line-icon';
import s from '../asistencia/asistencia.module.css';
import {JornadaTimeline,JornadaBento,JornadaTile} from '../asistencia/jornada-command';
import { Button } from "../ui";
import HorizonteClock from '../horizonte/clock';
import {useHorizonte} from '../horizonte/stage';
import {useLanguage} from '../components/localization/provider';
import {clockPanelText} from '../../lib/horizonte/clock-panel';

export type FreeWidgetSession={
 clock_in_at:string;clock_out_at:string|null;break_started_at:string|null;break_seconds:number;
};
const labels:Record<string,string>={
 ALREADY_CLOCKED_IN:'Ya tienes una jornada abierta.',
 NOT_CLOCKED_IN:'No existe una jornada abierta.',
 BREAK_ALREADY_STARTED:'Ya estás en una pausa.',
 BREAK_NOT_STARTED:'No hay pausa activa.',
 FREE_ORG_INACTIVE:'Esta empresa dejó el plan Free: utiliza la asistencia empresarial.',
 FORBIDDEN:'No tienes permisos para marcar esta jornada.',
 REQUEST_REUSED:'La operación ya fue registrada. Actualiza la pantalla.',
 FAILED:'No pudimos guardar la marca. Revisa tu conexión.'
};
function elapsedSeconds(session:FreeWidgetSession,now:number){
 const start=Date.parse(session.clock_in_at);
 const end=session.clock_out_at?Date.parse(session.clock_out_at):now;
 const activeBreak=session.break_started_at?Math.max(0,(now-Date.parse(session.break_started_at))/1000):0;
 return Math.max(0,Math.floor((end-start)/1000-session.break_seconds-activeBreak));
}
function elapsed(session:FreeWidgetSession|null,now:number|null){
 if(!session||now===null)return '00:00:00';
 const seconds=elapsedSeconds(session,now);
 const two=(n:number)=>String(n).padStart(2,'0');
 return `${two(Math.floor(seconds/3600))}:${two(Math.floor(seconds%3600/60))}:${two(seconds%60)}`;
}
export default function FreeHomeClock({organizationId,organizationName,initialSession}:{
 organizationId:string;organizationName:string;initialSession:FreeWidgetSession|null
}){
 const horizonte=useHorizonte();
 const t=clockPanelText(useLanguage().locale);
 const [session,setSession]=useState(initialSession);
 const [now,setNow]=useState<number|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState<{ok:boolean;text:string}|null>(null);
 useEffect(()=>{setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(timer)},[]);
 useEffect(()=>{setSession(initialSession)},[initialSession]);
 const active=Boolean(session&&!session.clock_out_at);
 const pause=Boolean(active&&session?.break_started_at);
 const state=!active?t("Fuera de turno"):pause?t("En descanso"):t("Trabajando");
 async function clock(action:'clock_in'|'break_start'|'break_end'|'clock_out'){
  if(busy)return;
  setBusy(true);setMessage(null);
  const body=new FormData();
  body.set('organization_id',organizationId);
  body.set('action',action);
  body.set('request_id',crypto.randomUUID());
  try{
   const res=await fetch('/api/organizations/free/time',{
    method:'POST',body,credentials:'same-origin',headers:{Accept:'application/json'},cache:'no-store'
   });
   const data=await res.json() as {ok?:boolean;code?:string;session?:FreeWidgetSession|null};
   if(!res.ok||!data.ok){
    setMessage({ok:false,text:t(labels[data.code??'']??"La marca no pudo guardarse. Comprueba tu jornada y vuelve a intentarlo.")});
    return;
   }
   if(data.session)setSession(data.session);
   setNow(Date.now());
   setMessage({ok:true,text:action==='clock_in'?t("Entrada guardada."):
    action==='clock_out'?t("Salida guardada."):action==='break_start'?t("Pausa iniciada."):t("Descanso terminado. Jornada reanudada.")});
  }catch{
   setMessage({ok:false,text:t("Sin conexión. No se guardó una marca offline; revisa tu conexión antes de intentarlo.")});
  }finally{setBusy(false)}
 }
 // Horizonte (móvil): misma sesión real y mismas acciones, con otra presentación.
 if(horizonte?.phone){
  const total=session&&now!==null?elapsedSeconds(session,now):null;
  return <HorizonteClock phase={pause?'break':active?'work':session?.clock_out_at?'done':'off'} busy={busy} exactDay={!session?.break_seconds}
   todaySeconds={total} breakSeconds={pause&&session?.break_started_at&&now!==null?Math.max(0,(now-Date.parse(session.break_started_at))/1000):null}
   events={session?[{type:'CLOCK_IN',at:session.clock_in_at},...(session.break_started_at?[{type:'BREAK_START',at:session.break_started_at}]:[]),...(session.clock_out_at?[{type:'CLOCK_OUT',at:session.clock_out_at}]:[])]:[]}
   primary={!active?[{label:'clockIn',icon:'checkin',onPress:()=>{void clock('clock_in');}}]:pause?[{label:'resume',icon:'resume',onPress:()=>{void clock('break_end');}}]:[{label:'pauseCta',icon:'break',onPress:()=>{void clock('break_start');}}]}
   secondary={active&&!pause?[{label:'clockOut',icon:'checkout',onPress:()=>{void clock('clock_out');}}]:[]}
   notes={message&&<p role="status" className={message.ok?s.ok:s.bad}>{message.text}</p>}
   links={[{href:'/organizations/free/'+organizationId+'/work',label:'records',icon:'history'}]}/>;
 }
 return <section className={s.homeClock + " " + s.jornadaPulse} data-jornada-state={pause?"ON_BREAK":active?"WORKING":"OUT_OF_SHIFT"} aria-label={t("Mi asistencia del plan gratuito")} aria-busy={busy}>
  <div className={s.jornadaPulseHero}>
  <header className={s.homeClockHead}>
   <div className={s.jornadaPulseIntro}><p className={s.homeClockEyebrow}>{t("MI JORNADA · PLAN FREE")}</p>
    <h2>{t("Mi jornada")}</h2><p className={s.muted}>{t("Organización:")} <span translate="no">{organizationName}</span></p></div>
   <span className={s.state} role="status">{state}</span>
  </header>
  <div className={s.homeClockMain}>
   <div className={s.jornadaPulseTime}><span className={s.jornadaPulseTimeLabel}>{t("TIEMPO REGISTRADO HOY")}</span>
    <p className={s.homeClockTimer} aria-live="off">{elapsed(session,now)}</p></div>
   <JornadaTimeline events={session?[{label:t("Entrada registrada"),at:session.clock_in_at},...(session.break_started_at?[{label:t("Inicio de pausa"),at:session.break_started_at}]:[]),...(session.clock_out_at?[{label:t("Salida registrada"),at:session.clock_out_at}]:[])]:[]}/>
   <div className={s.homeClockActions}>
    {!active?<Button disabled={busy} onClick={()=>clock('clock_in')}><LineIcon kind="checkin" size={20}/>{t("Registrar entrada")}</Button>:
     pause?<Button disabled={busy} onClick={()=>clock('break_end')}><LineIcon kind="resume" size={20}/>{t("Finalizar descanso")}</Button>:
     <><Button variant="secondary" disabled={busy} onClick={()=>clock('break_start')}><LineIcon kind="break" size={20}/>{t("Iniciar pausa / descanso")}</Button>
     <Button disabled={busy} onClick={()=>clock('clock_out')}><LineIcon kind="checkout" size={20}/>{t("Registrar salida")}</Button></>}
   </div>
  </div>
  </div>
  {message&&<p role="status" className={message.ok?s.ok:s.bad}>{message.text}</p>}
  <JornadaBento>
   <JornadaTile title={t("Mi tiempo")} icon="clock"><p className={s.commandValue}>{elapsed(session,now)}</p><p className={s.commandMuted}>{t("Tiempo neto de la sesión registrada.")}</p></JornadaTile>
   <JornadaTile title={t("Descansos")} icon="break"><p className={s.commandValue}>{session?Math.floor(session.break_seconds/60)+" min":"—"}</p><p className={s.commandMuted}>{pause?t("Pausa en curso; el total muestra descansos ya finalizados."):t("Descansos finalizados de la sesión.")}</p></JornadaTile>
   <JornadaTile title={t("Mis registros")} icon="history"><p className={s.commandMuted}>{t("Revisa tus entradas, salidas y descansos.")}</p><Link href={'/organizations/free/'+organizationId+'/work'}>{t("Consultar mis jornadas")}</Link></JornadaTile>
  </JornadaBento>
  <footer className={s.homeClockFooter}>
   <Link href={'/organizations/free/'+organizationId+'/work'}><span className={s.jornadaPulseLinkIcon}><LineIcon kind="clock" size={20}/></span><span>{t("Mis jornadas")}</span><LineIcon kind="navigate" size={16}/></Link>
  </footer>
 </section>;
}
