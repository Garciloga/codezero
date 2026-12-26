"use client";
import LocalizedClient from "../../components/localization/client";
import {useLanguage} from "../../components/localization/provider";
import {useCallback,useEffect,useState} from "react";
import s from "./leave.module.css";
import { Button, DatePicker, Select, TextArea } from "../../ui";

type Member={user_id:string;display_name:string;role:string};
type Delegate={id:string;delegatorId:string;delegateId:string;delegateName:string;
 startsAt:string;endsAt:string;revoked:boolean;expired:boolean};
async function call<T>(url:string,body?:object):Promise<T>{
 const r=await fetch(url,{method:body?"POST":"GET",credentials:"same-origin",
  cache:"no-store",headers:body?{"Content-Type":"application/json"}:undefined,
  body:body?JSON.stringify(body):undefined});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(String(d.detail??d.error??"No se pudo guardar la delegación"));
 return d as T;
}
export function LeaveManagerDelegations({organizationId}:{organizationId:string}){
  const {t: translated} = useLanguage();
 const [delegations,setDelegations]=useState<Delegate[]>([]);
 const [members,setMembers]=useState<Member[]>([]);
 const [actor,setActor]=useState("");
 const [isAdmin,setIsAdmin]=useState(false);
 const [delegator,setDelegator]=useState("");
 const [delegate,setDelegate]=useState("");
 const [startsAt,setStartsAt]=useState("");
 const [endsAt,setEndsAt]=useState("");
 const [reason,setReason]=useState("");
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  const u="/api/v1/leave/delegations?organizationId="+encodeURIComponent(organizationId);
  const r=await call<{delegations:Delegate[];candidates:Member[];
   actorId:string;isAdmin:boolean}>(u);
  setDelegations(r.delegations);setMembers(r.candidates);
  setActor(r.actorId);setIsAdmin(r.isAdmin);
  setDelegator(old=>old||r.actorId);
 },[organizationId]);
 useEffect(()=>{void load().catch(e=>setNotice((e as Error).message));},[load]);
 const create=async()=>{
  setBusy(true);setNotice("");
  try{
   await call("/api/v1/leave/delegations",{
    organizationId,delegatorId:isAdmin?delegator:actor,delegateId:delegate,
    startsAt:new Date(startsAt).toISOString(),endsAt:new Date(endsAt).toISOString(),
    reason:reason.trim(),idempotencyKey:crypto.randomUUID()
   });
   setNotice("Delegación temporal registrada. Solo concede aprobación de responsable directo, nunca de RR. HH.");
   setReason("");await load();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 };
 const revoke=async(d:Delegate)=>{
  const reason=window.prompt(translated("Motivo de revocación (mínimo 10 caracteres):"));
  if(!reason||reason.trim().length<10)return;
  setBusy(true);setNotice("");
  try{
   await call("/api/v1/leave/delegations/revoke",{
    organizationId,delegationId:d.id,reason:reason.trim(),idempotencyKey:crypto.randomUUID()
   });
   setNotice("Delegación revocada. El historial se conserva y el acceso queda invalidado.");
   await load();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 };
 const targetId=isAdmin?delegator:actor;
 const valid=!!delegate&&delegate!==targetId&&!!startsAt&&!!endsAt&&
  Number.isFinite(Date.parse(startsAt))&&Number.isFinite(Date.parse(endsAt))&&
  Date.parse(endsAt)>Date.parse(startsAt)&&
  Date.parse(endsAt)-Date.parse(startsAt)<=45*86400000&&reason.trim().length>=10;
 return <LocalizedClient><section id="leave-delegations" className={s.panel} aria-label="Delegados de aprobación temporales">
  <p className={s.eyebrow}>EQUIPO · APROBACIONES TEMPORALES</p>
  <h2>Delegar aprobaciones durante una ausencia</h2>
  <p className={s.muted}>Solo para solicitudes que correspondan a tu etapa como responsable directo. Máximo 45 días. La delegación no modifica el organigrama ni concede acceso a aprobaciones reservadas para RR. HH. Puede revocarse antes de terminar.</p>
  <div className={s.requestList}>
   {delegations.filter(d=>!d.expired).length===0?
    <p className={s.muted}>No hay delegaciones temporales vigentes.</p>:
    delegations.filter(d=>!d.expired).map(d=><article key={d.id} className={s.request}>
     <div><strong>{d.delegateName}</strong>
      <p>{new Date(d.startsAt).toLocaleString("es-MX")} — {new Date(d.endsAt).toLocaleString("es-MX")}</p>
      <p className={s.muted}>{d.revoked?"Revocada":d.delegateId===actor?"Asignada a ti":"Delegación programada o vigente"}</p>
     </div>
     {!d.revoked&&(isAdmin||d.delegatorId===actor)&&
      <Button variant="secondary" onClick={()=>void revoke(d)} disabled={busy}>Revocar</Button>}
    </article>)}
  </div>
  <div className={s.form}>
   {isAdmin&&<Select label="Responsable que delega" value={delegator} onChange={setDelegator} options={members.map(m=>({ id: m.user_id, label: `${m.display_name} · ${m.role}` }))} />}
   <Select label="Persona delegada" placeholder="Selecciona un responsable de la empresa" value={delegate||null} onChange={setDelegate} options={members.filter(m=>m.user_id!==targetId).map(m=>({ id: m.user_id, label: `${m.display_name} · ${m.role}` }))} />
   <div className={s.two}>
    <DatePicker label="Comienza" valueText={startsAt} onTextChange={e=>setStartsAt(e)} withTime />
    <DatePicker label="Termina" valueText={endsAt} onTextChange={e=>setEndsAt(e)} withTime />
   </div>
   <TextArea label="Motivo" value={reason} onChange={e=>setReason(e)} rows={2} />
   <Button onClick={()=>void create()} disabled={busy||!valid}>Registrar delegación</Button>
  </div>
  {notice&&<p className={s.notice} role="status">{notice}</p>}
 </section></LocalizedClient>;
}
