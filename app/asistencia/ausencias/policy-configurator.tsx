"use client";
import {useCallback,useEffect,useState,type FormEvent} from "react";
import s from "./leave.module.css";

type LeavePolicy={id:string;name:string;category:string;jurisdiction_code:string;is_paid:boolean;
 policy_config?:{unit_settings?:{tracking_unit?:string};accrual_and_tenure?:{frequency?:string}}};
const OPTIONS=[
 {value:"VACATION_STATUTORY",label:"Vacaciones legales · México",balance:true},
 {value:"UNPAID_LEAVE",label:"Permiso sin goce de sueldo",balance:false},
 {value:"SICK_LEAVE_SOCIAL_SECURITY",label:"Incapacidad de seguridad social",balance:false},
 {value:"MATERNITY_PATERNITY",label:"Maternidad y paternidad",balance:false},
 {value:"JURY_DUTY_CIVIC",label:"Deber cívico",balance:false},
] as const;
const MX_TENURE_TIERS=[
 {min_years:1,max_years:1,annual_entitlement:12},
 {min_years:2,max_years:2,annual_entitlement:14},
 {min_years:3,max_years:3,annual_entitlement:16},
 {min_years:4,max_years:4,annual_entitlement:18},
 {min_years:5,max_years:5,annual_entitlement:20},
 {min_years:6,max_years:10,annual_entitlement:22},
 {min_years:11,max_years:15,annual_entitlement:24},
 {min_years:16,max_years:20,annual_entitlement:26}
];
async function request<T>(url:string,opts?:RequestInit):Promise<T>{
 const response=await fetch(url,{credentials:"same-origin",cache:"no-store",...opts});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(String(data.error??"No se pudo guardar la política"));
 return data as T;
}
export function LeavePolicyConfigurator({organizationId}:{organizationId:string}){
 const [policies,setPolicies]=useState<LeavePolicy[]>([]);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [feedback,setFeedback]=useState("");
 const [name,setName]=useState("Vacaciones LFT · México");
 const [category,setCategory]=useState<string>("VACATION_STATUTORY");
 const [paid,setPaid]=useState(true);
 const [notice,setNotice]=useState("7");
 const [maxDays,setMaxDays]=useState("20");
 const [waiting,setWaiting]=useState("180");
 const [halfDay,setHalfDay]=useState(true);
 const [holidays,setHolidays]=useState(true);
 const [restDays,setRestDays]=useState(true);
 const legal=category==="VACATION_STATUTORY";
 const load=useCallback(async()=>{
  setLoading(true);
  try{
   const result=await request<{policies:LeavePolicy[]}>("/api/v1/leave/policies?organizationId="+encodeURIComponent(organizationId)+"&catalog=all");
   setPolicies(result.policies??[]);
  }catch(e){setFeedback((e as Error).message);}finally{setLoading(false);}
 },[organizationId]);
 useEffect(()=>{void load();},[load]);
 const changeCategory=(value:string)=>{
  setCategory(value);setPaid(value==="VACATION_STATUTORY");
  setName(OPTIONS.find(x=>x.value===value)?.label??"Nueva política");
  setNotice(value==="VACATION_STATUTORY"?"7":"0");
 };
 const submit=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();
  const advance=Number(notice),maximum=Number(maxDays),waitingDays=Number(waiting);
  if(name.trim().length<3||name.trim().length>150||
   !Number.isInteger(advance)||advance<0||advance>180||
   !Number.isInteger(maximum)||maximum<1||maximum>365||
   !Number.isInteger(waitingDays)||waitingDays<0||waitingDays>730){
   setFeedback("Revisa el nombre y los días: aviso 0–180, duración 1–365 y antigüedad 0–730.");return;
  }
  if(!OPTIONS.some(x=>x.value===category)){setFeedback("Categoría no admitida");return;}
  setSaving(true);setFeedback("");
  try{
   const policyConfig={
    unit_settings:{tracking_unit:"DAYS",allow_half_days:halfDay,
     allow_hourly_requests:false,standard_hours_per_day:8,
     count_calendar_days_instead_of_workdays:false,
     exclude_public_holidays:holidays,exclude_weekly_rest_days:restDays},
    accrual_and_tenure:{frequency:legal?"ANNUAL_ANNIVERSARY":"NONE_UNLIMITED",
     prorate_first_year:legal,waiting_period_days_from_hire:legal?waitingDays:0,
     accrue_during_waiting_period:legal,tenure_tiers:legal?MX_TENURE_TIERS:[]},
    carryover_and_expiration:{allow_carryover:legal,max_carryover_units:legal?6:0,
     expire_statutory_after_months:legal?18:0,never_expire_accrued_balance:false,
     allow_negative_balance:false,max_negative_units:0},
    request_constraints:{min_advance_notice_days:advance,
     min_advance_notice_for_long_leave_days:Math.max(advance,legal?15:0),
     long_leave_threshold_days:5,min_consecutive_days_per_request:1,
     max_consecutive_days_per_request:maximum,require_attachment:false,
     blackout_periods:[]},
    team_coverage_and_approvals:{max_concurrent_absent_pct_in_dept:20,
     max_concurrent_absent_same_role:2,require_delegate_assignment_for_managers:true,
     approval_chain:["DIRECT_MANAGER","HR_ADMIN_IF_LONG_LEAVE"],auto_escalate_after_hours:48},
    // Required by the existing schema; no payroll calculation is activated.
    payroll_and_compliance:{block_clock_in_during_leave:true}
   };
   await request("/api/v1/leave/policies",{method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({organizationId,name:name.trim(),category,jurisdictionCode:"MX",isPaid:paid,policyConfig})});
   setFeedback("Política creada para esta empresa. Asigna la política a los empleados en la sección siguiente.");
   await load();
   window.dispatchEvent(new Event("leave:policies-updated"));
  }catch(e){setFeedback((e as Error).message);}finally{setSaving(false);}
 };
 return <section className={s.panel} aria-labelledby="policy-config-heading">
  <div className={s.sectionHeading}><div>
   <p className={s.eyebrow}>01 · CATÁLOGO DE REGLAS</p>
   <h2 id="policy-config-heading">Crear política de ausencias</h2>
   <p className={s.muted}>Cada política pertenece únicamente a esta empresa. No genera saldos hasta que se asigne y se contabilicen sus derechos.</p>
  </div><span className={s.tag}>{policies.length} políticas</span></div>
  <div className={s.policyCatalog} aria-live="polite">
   {loading?<p className={s.muted}>Consultando políticas…</p>:
   !policies.length?<p className={s.catalogEmpty}>Aún no hay políticas. Configura la primera abajo.</p>:
   policies.map(p=><article className={s.catalogItem} key={p.id}>
    <strong>{p.name}</strong><span>{p.jurisdiction_code} · {p.category==="VACATION_STATUTORY"?"Vacaciones legales":OPTIONS.find(x=>x.value===p.category)?.label??p.category}</span>
   </article>)}
  </div>
  <form className={s.form} onSubmit={e=>void submit(e)}>
   <div className={s.two}>
    <label>Tipo de política
     <select value={category} onChange={e=>changeCategory(e.target.value)} required>
      {OPTIONS.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}
     </select>
    </label>
    <label>Nombre visible para empleados
     <input value={name} minLength={3} maxLength={150} onChange={e=>setName(e.target.value)} required/>
    </label>
   </div>
   {legal&&<p className={s.infoNote}>Plantilla base para México: 12 días tras el primer aniversario, progresión por antigüedad. Revisa las condiciones con RR. HH. antes de asignarla; no sustituye asesoría legal.</p>}
   {!legal&&<p className={s.infoNote}>Esta categoría no otorga automáticamente un saldo anual: las solicitudes siguen requiriendo autorización y quedan auditadas.</p>}
   <div className={s.two}>
    <label>Días de anticipación mínima
     <input type="number" min="0" max="180" step="1" value={notice} onChange={e=>setNotice(e.target.value)} required/>
    </label>
    <label>Máximo de días por solicitud
     <input type="number" min="1" max="365" step="1" value={maxDays} onChange={e=>setMaxDays(e.target.value)} required/>
    </label>
   </div>
   {legal&&<div className={s.two}>
    <label>Espera mínima desde la contratación (días)
     <input type="number" min="0" max="730" step="1" value={waiting} onChange={e=>setWaiting(e.target.value)} required/>
    </label>
    <div className={s.formHelp}>Los derechos se registran mediante el libro mayor; cambiar este dato no concede días automáticamente.</div>
   </div>}
   <div className={s.checkGrid}>
    <label><input type="checkbox" checked={paid} disabled={category==="UNPAID_LEAVE"} onChange={e=>setPaid(e.target.checked)}/> Ausencia remunerada (clasificación, sin nómina)</label>
    <label><input type="checkbox" checked={halfDay} onChange={e=>setHalfDay(e.target.checked)}/> Permitir medios días</label>
    <label><input type="checkbox" checked={holidays} onChange={e=>setHolidays(e.target.checked)}/> Excluir días festivos</label>
    <label><input type="checkbox" checked={restDays} onChange={e=>setRestDays(e.target.checked)}/> Excluir días de descanso</label>
   </div>
   <div className={s.formFooter}>
    <p className={s.muted}>Guardar crea una política real. No activa nómina ni aplica derechos a personas hasta su asignación.</p>
    <button className={s.primary} disabled={saving||loading} type="submit">{saving?"Guardando…":"Crear política"}</button>
   </div>
  </form>
  {feedback&&<p className={s.notice} role="status">{feedback}</p>}
 </section>;
}
