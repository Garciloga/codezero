"use client";
import {useEffect,useState} from "react";
import s from "./leave.module.css";
type Concept={id:string;code:string;label:string;category:string;jurisdiction:string};
type Item={draftId:string;sourceClass:string[]|null;conceptId:string|null;code:string|null;mappedBy:string|null};
type Info={catalog:Concept[];items:Item[];review:{decision:string;reason:string}|null};
const categories=["VACATION_STATUTORY","PERSONAL_PTO","SICK_LEAVE_COMPANY","SICK_LEAVE_SOCIAL_SECURITY","MATERNITY_PATERNITY","BEREAVEMENT","UNPAID_LEAVE","COMP_TIME_USED","JURY_DUTY_CIVIC"];
async function call<T>(url:string,body?:object):Promise<T>{
 const response=await fetch(url,{method:body?"POST":"GET",credentials:"same-origin",
  cache:"no-store",headers:body?{"Content-Type":"application/json"}:undefined,
  body:body?JSON.stringify(body):undefined});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(String(result.detail??result.error??"Sin autorización"));
 return result as T;
}
export function LeavePayrollConcepts(props:{organizationId:string;packetId:string;actorId:string;
 preparedBy:string;documentReview:string;handoffState:string;onUpdated?:()=>void}){
 const {organizationId,packetId,actorId,preparedBy,documentReview,handoffState,onUpdated}=props;
 const [info,setInfo]=useState<Info|null>(null);
 const [selected,setSelected]=useState<Record<string,string>>({});
 const [code,setCode]=useState("");
 const [label,setLabel]=useState("");
 const [category,setCategory]=useState("UNPAID_LEAVE");
 const [jurisdiction,setJurisdiction]=useState("MX_LFT");
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 async function reload(){
  const url="/api/v1/leave/payroll/concepts?organizationId="+encodeURIComponent(organizationId)+
   "&packetId="+encodeURIComponent(packetId);
  const result=await call<{mapping:Info}>(url);
  setInfo(result.mapping);
 }
 useEffect(()=>{void reload().catch(e=>setNotice((e as Error).message));},[organizationId,packetId]);
 async function act(url:string,body:object,success:string){
  setBusy(true);setNotice("");
  try{await call(url,body);await reload();onUpdated?.();setNotice(success);}
  catch(e){setNotice((e as Error).message);}
  finally{setBusy(false);}
 }
 async function decide(decision:"ACKNOWLEDGE_CONCEPT_MAPPING"|"RETURN_CONCEPT_MAPPING"){
  const reason=window.prompt("Motivo de revisión documental (mínimo 10 caracteres):");
  if(!reason||reason.trim().length<10)return;
  await act("/api/v1/leave/payroll/packets/"+packetId+"/concepts/review",{
   organizationId,decision,reason:reason.trim(),idempotencyKey:crypto.randomUUID()
  },"Decisión registrada. No se autorizan pagos ni exportaciones.");
 }
 const eligible=documentReview==="ACKNOWLEDGE_FOR_PAYROLL_REVIEW"&&
  handoffState!=="STALE"&&handoffState!=="RETURNED"&&handoffState!=="MAPPING_RETURNED"&&!info?.review;
 const independent=actorId!==preparedBy&&!!info&&info.items.every(i=>i.mappedBy!==actorId);
 return <div className={s.preview}>
  <h3>Conceptos documentales por empresa</h3>
  <p className={s.muted}>El concepto debe coincidir con el tipo legal de ausencia y jurisdicción de origen. No indica horas pagables, salario ni deducciones.</p>
  {!info?<p className={s.muted}>Consultando clasificaciones…</p>:<>
   <div className={s.requestList}>
    {info.items.map(item=><div key={item.draftId} className={s.request}>
     <div><strong>Comprobante {item.draftId.slice(0,8)}</strong>
      <p>{item.sourceClass?.join(" · ")??"Origen mixto o desconocido"}</p>
      <p>{item.code?"Código: "+item.code:"Sin clasificar"}</p>
     </div>
     {!item.conceptId&&eligible&&<div className={s.actions}>
      <select aria-label={"Concepto "+item.draftId} value={selected[item.draftId]??""}
       onChange={e=>setSelected(old=>({...old,[item.draftId]:e.target.value}))}>
       <option value="">Elegir código compatible</option>
       {info.catalog.filter(c=>item.sourceClass?.[0]===c.category&&
        item.sourceClass?.[1]===c.jurisdiction).map(c=>
        <option key={c.id} value={c.id}>{c.code} · {c.label}</option>)}
      </select>
      <button type="button" disabled={busy||!selected[item.draftId]} onClick={()=>void act(
       "/api/v1/leave/payroll/packets/"+packetId+"/concepts",{
        organizationId,draftId:item.draftId,conceptId:selected[item.draftId],
        idempotencyKey:crypto.randomUUID()
       },"Código asignado y pendiente de revisión independiente.")}>Asignar</button>
     </div>}
    </div>)}
   </div>
   {info.review?<p className={s.notice} role="status">Revisión: {info.review.decision}.
    {info.review.reason}</p>:<>
    {eligible&&<div className={s.form}>
     <h3>Crear código documental</h3>
     <div className={s.two}>
      <label>Código<input maxLength={32} value={code}
       onChange={e=>setCode(e.target.value.toUpperCase())}/></label>
      <label>Descripción<input maxLength={120} value={label}
       onChange={e=>setLabel(e.target.value)}/></label>
     </div>
     <div className={s.two}>
      <label>Tipo<select value={category} onChange={e=>setCategory(e.target.value)}>
       {categories.map(c=><option key={c} value={c}>{c}</option>)}
      </select></label>
      <label>Jurisdicción<input maxLength={30} value={jurisdiction}
       onChange={e=>setJurisdiction(e.target.value.toUpperCase())}/></label>
     </div>
     <button type="button" disabled={busy||code.length<2||label.trim().length<3}
      onClick={()=>void act("/api/v1/leave/payroll/concepts",{
       organizationId,code,label,category,jurisdiction
      },"Concepto creado; no es un código de pago.")}>Registrar concepto</button>
    </div>}
    {eligible&&independent&&<div className={s.actions}>
     {info.items.length>0&&info.items.every(i=>!!i.conceptId)&&
      <button type="button" disabled={busy}
       onClick={()=>void decide("ACKNOWLEDGE_CONCEPT_MAPPING")}>Validar mapeo</button>}
     <button type="button" disabled={busy} onClick={()=>void decide("RETURN_CONCEPT_MAPPING")}>
      Devolver mapeo</button>
    </div>}
   </>}
  </>}
  {notice&&<p className={s.notice} role="status">{notice}</p>}
 </div>;
}
