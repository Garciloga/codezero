"use client";
import {useState} from "react";
import ui from "./contracts.module.css";

type BoundaryImpact={
 status:string;
 direction?:"EARLIER_HIRE_DATE"|"LATER_HIRE_DATE";
 affectedDateRange?:{from:string;to:string};
 ledger?:{
  recordCount:number;groupCount:number;truncated:boolean;
  groups:Array<{policyId:string;bucketId:string;transactionType:string;
    recordCount:number;netUnits:number;absoluteUnits:number}>;
 };
 buckets?:{recordCount:number;truncated:boolean;
  items:Array<{policyId:string;bucketId:string;effectiveFrom:string;expiresAt:string|null}>};
 leaveRequestsByStatus?:Array<{status:string;requests:number;firstStart:string;lastEnd:string}>;
 attendance?:{sessionCount:number;timecardCount:number;acceptedPunchCount:number;
  dayCount:number;truncated:boolean;
  days:Array<{date:string;sessions:number;timecards:number;workedMinutes:number;
    approvedCards:number;lockedCards:number}>};
 automaticPostingAllowed?:boolean;
 requiresPolicyAndLegalReview?:boolean;
};
const fmt=(n:number|undefined)=>Number(n??0).toLocaleString("es-MX",{maximumFractionDigits:4});
export function ContractBoundaryImpact({organizationId,employeeUserId,contractId,caseId}:{
 organizationId:string;employeeUserId:string;contractId:string;caseId:string;
}){
 const [value,setValue]=useState<BoundaryImpact|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 async function inspect(){
   setLoading(true);setError("");setValue(null);
   try{
     const uri=new URL("/api/hr/employee-contracts/boundary",window.location.origin);
     for(const [key,v] of Object.entries({organizationId,employeeUserId,contractId,caseId}))
       uri.searchParams.set(key,v);
     const res=await fetch(uri.toString(),{credentials:"same-origin",cache:"no-store"});
     const report=await res.json() as BoundaryImpact;
     if(!res.ok||report.status!=="PREVIEW_ONLY")throw Error("BOUNDARY_UNAVAILABLE");
     setValue(report);
   }catch{
     setError("No fue posible cargar el inventario. El contrato y los movimientos permanecen intactos.");
   }finally{setLoading(false);}
 }
 return <div className={ui.impactPanel}>
   <button type="button" className="btn secondary" disabled={loading} onClick={inspect}>
     {loading?"Analizando fechas…":"Consultar movimientos en el tramo afectado"}
   </button>
   {error&&<p role="alert" className={ui.impactError}>{error}</p>}
   {value&&<section aria-live="polite">
     <h4>Inventario histórico del tramo {value.affectedDateRange?.from} al {value.affectedDateRange?.to}</h4>
     <p className={ui.muted}>{value.direction==="EARLIER_HIRE_DATE"
       ?"La propuesta adelanta el ingreso y amplía el periodo contractual."
       :"La propuesta retrasa el ingreso y acorta el periodo contractual."}</p>
     <div className={ui.impactGrid}>
       <div className={ui.impactItem}><span>Movimientos de vacaciones</span>
         <strong>{fmt(value.ledger?.recordCount)}</strong></div>
       <div className={ui.impactItem}><span>Bolsas con alta o vencimiento en el tramo</span>
         <strong>{fmt(value.buckets?.recordCount)}</strong></div>
       <div className={ui.impactItem}><span>Jornadas registradas</span>
         <strong>{fmt(value.attendance?.sessionCount)}</strong></div>
       <div className={ui.impactItem}><span>Fichajes originales aceptados</span>
         <strong>{fmt(value.attendance?.acceptedPunchCount)}</strong></div>
       <div className={ui.impactItem}><span>Hojas de asistencia calculadas</span>
         <strong>{fmt(value.attendance?.timecardCount)}</strong></div>
       <div className={ui.impactItem}><span>Días con evidencia de asistencia</span>
         <strong>{fmt(value.attendance?.dayCount)}</strong></div>
     </div>
     {(value.ledger?.groups?.length??0)>0&&<details className={ui.details}>
       <summary>Desglose del libro de vacaciones por bolsa y tipo</summary>
       <ul className={ui.audit}>{value.ledger?.groups.map((g,i)=><li key={g.bucketId+g.transactionType+i}>
         <strong>{g.transactionType}</strong> · {fmt(g.netUnits)} unidades netas
         <p className={ui.muted}>Bolsa {g.bucketId.slice(0,8)} · Política {g.policyId.slice(0,8)}
           {" · "+fmt(g.recordCount)+" movimientos · "+fmt(g.absoluteUnits)+" unidades absolutas"}
         </p>
       </li>)}</ul>
       {value.ledger?.truncated&&<p className={ui.impactError}>El detalle supera 100 grupos;
         el recuento total es completo. Se necesita revisar la totalidad antes de ajustar.</p>}
     </details>}
     {(value.leaveRequestsByStatus?.length??0)>0&&<details className={ui.details}>
       <summary>Solicitudes de ausencia coincidentes</summary>
       <ul className={ui.audit}>{value.leaveRequestsByStatus?.map(x=>
         <li key={x.status}>{x.status}: {fmt(x.requests)} solicitudes
           <p className={ui.muted}>Entre {x.firstStart} y {x.lastEnd}</p>
         </li>)}</ul>
     </details>}
     {(value.attendance?.days?.length??0)>0&&<details className={ui.details}>
       <summary>Asistencia por día, con horas calculadas</summary>
       <ul className={ui.audit}>{value.attendance?.days.map(d=><li key={d.date}>
         <strong>{d.date}</strong> · {fmt(d.workedMinutes)} minutos calculados
         <p className={ui.muted}>{fmt(d.sessions)} jornadas · {fmt(d.timecards)} tarjetas
           {" · "+fmt(d.approvedCards)+" aprobadas · "+fmt(d.lockedCards)+" cerradas"}
         </p>
       </li>)}</ul>
       {value.attendance?.truncated&&<p className={ui.impactError}>
         Se muestran los primeros 90 días con evidencia; el recuento total es completo.
       </p>}
     </details>}
     <p className={ui.muted}><strong>Solo diagnóstico.</strong> No se han concedido,
       descontado ni trasladado días u horas. Cualquier compensación requiere contrastar
       la política, la legislación aplicable y los movimientos existentes.</p>
   </section>}
 </div>;
}
