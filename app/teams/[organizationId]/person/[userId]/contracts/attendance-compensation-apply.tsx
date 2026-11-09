"use client";
import {useState} from "react";
import ui from "./contracts.module.css";

type OptionsResponse={
 status:string;
 originalDay?:string;
 deltaMinutes?:number;
 categories?:string[];
 targetPeriods?:Array<{id:string;startsOn:string;endsOn:string}>;
};
export function AttendanceCompensationApply({
 organizationId,employeeUserId,contractId,caseId,proposalId,endpoint,deltaMinutes
}:{
 organizationId:string;employeeUserId:string;contractId:string;caseId:string;
 proposalId:string;endpoint:string;deltaMinutes:number;
}){
 const [options,setOptions]=useState<OptionsResponse|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 async function inspect(){
   setLoading(true);setError("");setOptions(null);
   try{
     const url=new URL("/api/hr/employee-contracts/attendance-options",window.location.origin);
     for(const [key,value] of Object.entries({
       organizationId,employeeUserId,contractId,caseId,proposalId
     }))url.searchParams.set(key,value);
     const res=await fetch(url,{credentials:"same-origin",cache:"no-store"});
     if(!res.ok)throw Error("OPTIONS_UNAVAILABLE");
     const payload=await res.json() as OptionsResponse;
     setOptions(payload);
   }catch{
     setError("No fue posible consultar las categorías o periodos. No se realizó ningún ajuste.");
   }finally{setLoading(false);}
 }
 return <details className={ui.details}>
   <summary>Aplicar minutos al siguiente periodo abierto</summary>
   <p className={ui.muted}>Este ajuste no cambia la tarjeta, los fichajes ni la
     aprobación del periodo original; crea un movimiento retroactivo con
     <strong> importe monetario nulo</strong>.</p>
   <button type="button" className="btn secondary" disabled={loading} onClick={inspect}>
     {loading?"Revisando periodos…":"Consultar categorías y periodos elegibles"}
   </button>
   {error&&<p role="alert" className={ui.impactError}>{error}</p>}
   {options&&options.status!=="READY"&&
     <p role="status" className={ui.muted}>No es posible aplicar esta propuesta:
       {" "+(({
         APPROVAL_REQUIRED:"falta autorización independiente",
         ALREADY_APPLIED:"ya fue aplicada",
         EMPLOYEE_INACTIVE:"el empleado no está activo",
         UNIQUE_SOURCE_CARD_REQUIRED:"no existe una única tarjeta calculada válida para el día",
         ORIGINAL_PERIOD_NOT_LOCKED:"el periodo original todavía no está cerrado",
         NO_ELIGIBLE_OPTIONS:"no existe un periodo abierto actual o categoría válida"
       } as Record<string,string>)[options.status]??"es necesaria una revisión adicional")}.
       No se modificó el historial.</p>}
   {options?.status==="READY"&&
     <form method="post" action={endpoint}>
       <input type="hidden" name="action" value="post_attendance_compensation"/>
       <input type="hidden" name="employee_user_id" value={employeeUserId}/>
       <input type="hidden" name="contract_id" value={contractId}/>
       <input type="hidden" name="case_id" value={caseId}/>
       <input type="hidden" name="proposal_id" value={proposalId}/>
       <label>Periodo de destino abierto
         <select name="target_period_id" required defaultValue="">
           <option value="" disabled>Seleccionar periodo</option>
           {options.targetPeriods?.map(p=>
             <option key={p.id} value={p.id}>{p.startsOn} – {p.endsOn}</option>)}
         </select>
       </label>
       <label>Categoría registrada en la tarjeta original
         <select name="pay_bucket" required defaultValue="">
           <option value="" disabled>Seleccionar categoría</option>
           {options.categories?.map(x=><option value={x} key={x}>
             {x.replaceAll("_"," ")}
           </option>)}
         </select>
       </label>
       <p className={ui.muted}>Día original: {options.originalDay} · diferencia propuesta:
         {" "+deltaMinutes+" minutos"}. Se usará el periodo de destino,
         sin recalcular importes salariales.</p>
       <label>
         <input type="checkbox" name="confirm_apply_attendance" required/>
         Confirmo que revisé los fichajes, categoría, minutos y periodo
         de destino, y autorizo registrar el ajuste retroactivo sin nómina.
       </label>
       <button className="btn" type="submit">Aplicar ajuste retroactivo autorizado</button>
     </form>}
 </details>;
}
