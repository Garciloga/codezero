"use client";
import {useState} from "react";
import {postJson,explain} from "../api";
import s from "../asistencia.module.css";

export type ApprovalSettings={
 overtime_stages:string[];leave_stages:string[]|null;
 weekly_overtime_limit_minutes:number;weekly_overtime_limit_source?:"LEGAL_SCHEDULE"|"ORG_OVERRIDE";warning_percent:number;
};
type Member={user_id:string;display_name:string|null;role:string};
const EMPTY="NONE",LEGACY="LEGACY";
const ROLES=[{value:"DIRECT_MANAGER",label:"Responsable directo del empleado"},{value:"HR_ADMIN",label:"Responsable de ausencias / Admin de RH"}];
function StageSelect({value,onChange,members,first,legacy}:{value:string;onChange:(v:string)=>void;members:Member[];first:boolean;legacy?:boolean}){
 return <select className={s.input} value={value} onChange={e=>onChange(e.target.value)}>
  {legacy&&<option value={LEGACY}>Usar flujo de la política de Time Off existente</option>}
  <option value={EMPTY}>{first?"Sin aprobaciones (autorización automática)":"Sin este nivel"}</option>
  {ROLES.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}
  {members.filter(m=>["owner","admin","manager","supervisor"].includes(m.role))
   .map(m=><option key={m.user_id} value={"USER:"+m.user_id}>{m.display_name??m.user_id} · {m.role}</option>)}
 </select>;
}
function StageRow({label,stages,setStages,members,legacy}:{label:string;stages:string[];setStages:(v:string[])=>void;members:Member[];legacy?:boolean}){
 return <fieldset className={s.panel}><legend className={s.name}>{label}</legend>
  <p className={s.muted}>La aprobación es secuencial. Solo pasa al nivel siguiente cuando el anterior la aprueba. Un rechazo termina el flujo.</p>
  <div className={s.grid2}>{[0,1,2].map(n=><label key={n}>Nivel {n+1}
   <StageSelect first={n===0} legacy={legacy&&n===0} members={members}
    value={stages[n]??(legacy&&n===0?LEGACY:EMPTY)}
    onChange={v=>setStages(stages.map((x,i)=>i===n?v:x))} />
  </label>)}</div>
 </fieldset>;
}
export function OvertimeApprovalSettings({organizationId,members,initial}:{
 organizationId:string;members:Member[];initial:ApprovalSettings|null;
}){
 const [limit,setLimit]=useState(String((initial?.weekly_overtime_limit_minutes??540)/60));
 const [followLegal,setFollowLegal]=useState((initial?.weekly_overtime_limit_source??"LEGAL_SCHEDULE")==="LEGAL_SCHEDULE");
 const [warning,setWarning]=useState(String(initial?.warning_percent??80));
 const [ot,setOt]=useState<string[]>(Array.from({length:3},(_,i)=>(initial?.overtime_stages??["HR_ADMIN"])[i]??EMPTY));
 const [leave,setLeave]=useState<string[]>([...(initial?.leave_stages??[LEGACY]),EMPTY,EMPTY].slice(0,3));
 const [pending,setPending]=useState(false),[message,setMessage]=useState("");
 function normalize(values:string[],legacy=false):string[]|null|false{
  const first=values[0];
  if(legacy&&first===LEGACY){
   if(values.slice(1).some(x=>x!==EMPTY))return false;
   return null;
  }
  const end=values.findIndex(x=>x===EMPTY);
  if(end>=0&&values.slice(end+1).some(x=>x!==EMPTY))return false;
  const active=values.filter(x=>x!==EMPTY&&x!==LEGACY);
  if(legacy&&active.length===0)return false;
  if(new Set(active).size!==active.length)return false;
  return active;
 }
 async function save(){
  setMessage("");
  const overtimeStages=normalize(ot),leaveStages=normalize(leave,true);
  const weeklyLimitMinutes=Math.round(Number(limit)*60),warningPercent=Number(warning);
  if(overtimeStages===false||leaveStages===false||!Number.isInteger(weeklyLimitMinutes)
   ||weeklyLimitMinutes<0||weeklyLimitMinutes>10080||!Number.isInteger(warningPercent)
   ||warningPercent<50||warningPercent>99){
    setMessage("Revisa los niveles, evita saltos o responsables repetidos y verifica los límites.");return;
  }
  setPending(true);
  const r=await postJson("/api/v1/overtime/settings",{
   organizationId,overtimeStages,leaveStages,weeklyLimitMinutes,warningPercent,
   weeklyLimitSource:followLegal?"LEGAL_SCHEDULE":"ORG_OVERRIDE"
  });
  setPending(false);
  setMessage(r.ok?"Flujos y alertas guardados. Solo aplican a solicitudes nuevas.":r.data?.detail as string||explain(r.code));
 }
 return <section id="aprobaciones" className={s.panel}>
  <h2>Horas extra · Alertas y flujos de aprobación</h2>
  <p className={s.muted}>Puedes asignar responsables diferentes en hasta tres niveles. Solo los administradores pueden modificar este apartado. Los topes generan alertas; no eliminan la obligación de registrar y pagar horas trabajadas conforme a la normativa aplicable.</p>
  <div className={s.grid2}>
   <label>Tope de alerta de horas extra por semana
    <span className={s.row}><input className={s.input} type="number" min="0" max="168" step="0.25" value={limit} onChange={e=>setLimit(e.target.value)} /> <span className={s.muted}>h (0 = alertas desactivadas)</span></span>
   </label>
   <label className={s.row}><input type="checkbox" checked={followLegal} onChange={e=>setFollowLegal(e.target.checked)} /> Seguir el tope legal vigente por fecha (9 h en 2026–2027 hasta 12 h en 2030; umbrales por validar con abogado laboral). Si lo desmarcas, el valor de arriba solo puede ser más estricto.</label>
   <label>Alertar al alcanzar
    <span className={s.row}><input className={s.input} type="number" min="50" max="99" step="1" value={warning} onChange={e=>setWarning(e.target.value)} /> <span className={s.muted}>% del tope semanal</span></span>
   </label>
  </div>
  <StageRow label="Solicitudes de tiempo extra" stages={ot} setStages={setOt} members={members} />
  <StageRow label="Vacaciones y Time Off" stages={leave} setStages={setLeave} members={members} legacy />
  <div className={s.row}><button className={s.btn} disabled={pending} onClick={save} type="button">{pending?"Guardando…":"Guardar alertas y aprobadores"}</button>
   {message&&<span role="status" className={s.muted}>{message}</span>}</div>
 </section>;
}
