"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {useLanguage} from "../components/localization/provider";
import {LANGUAGE_TAGS} from "../../lib/localization/shared";
import {pocketHomeText} from "../../lib/horizonte/pocket-home";
import s from "./mobile-workday.module.css";

type Policy={id:string;name:string;category:string;policy_config?:{unit_settings?:{tracking_unit?:string}}};
type Balance={availableUnits:number};
type LeaveRequest={id:string;status:string};
type Snapshot={policy:Policy|null;balance:number|null;pending:number;vacationPolicies:number}|null;

/** Optional, read-only snapshot. The leave API checks membership, employee and policy. */
export default function PocketLeavePreview({organizationId}:{organizationId:string}){
 const {locale}=useLanguage(),t=pocketHomeText(locale);
 const [snapshot,setSnapshot]=useState<Snapshot>(null);
 const [state,setState]=useState<"loading"|"ready"|"unavailable">("loading");
 const timeOffHref="/time-off?empresa="+encodeURIComponent(organizationId)+"&origen=pocket";

 useEffect(()=>{
  const controller=new AbortController();
  setState("loading");
  setSnapshot(null);
  const root="/api/v1/leave/";
  const query="?organizationId="+encodeURIComponent(organizationId);
  const request=async<T,>(route:string):Promise<T>=>{
   const response=await fetch(root+route+query,{
    method:"GET",cache:"no-store",credentials:"same-origin",signal:controller.signal,
   });
   if(!response.ok)throw new Error("Leave preview not available");
   return response.json() as Promise<T>;
  };
  void Promise.all([
   request<{policies:Policy[]}>("policies"),
   request<{policies:Record<string,Balance>}>("balance"),
   request<{requests:LeaveRequest[]}>("requests"),
  ]).then(([policies,balances,requests])=>{
   if(controller.signal.aborted)return;
   const vacationPolicies=(policies.policies??[]).filter(p=>p.category==="VACATION_STATUTORY");
   // Different vacation policies may have different units or jurisdictions.
   // Never invent a total by summing unrelated ledgers.
   const vacation=vacationPolicies.length===1?vacationPolicies[0]:null;
   const available=vacation?balances.policies?.[vacation.id]?.availableUnits??0:null;
   setSnapshot({
    policy:vacation,
    vacationPolicies:vacationPolicies.length,
    balance:typeof available==="number"&&Number.isFinite(available)?available:null,
    pending:(requests.requests??[]).filter(r=>r.status==="PENDING_APPROVAL").length,
   });
   setState("ready");
  }).catch(()=>{
   if(!controller.signal.aborted){setState("unavailable");setSnapshot(null);}
  });
  return ()=>controller.abort();
 },[organizationId]);
 const units=snapshot?.policy?.policy_config?.unit_settings?.tracking_unit==="HOURS"?"horas":"días";
 return <section className={s.leavePreview} aria-labelledby="pocket-leave-summary-title" aria-busy={state==="loading"}>
  <div className={s.leavePreviewHeading}>
   <h2 id="pocket-leave-summary-title">{t("Mis vacaciones y solicitudes")}</h2>
   <Link prefetch={false} href={timeOffHref}>{t("Ver Time Off")}</Link>
  </div>
  {state==="loading"?<p role="status" className={s.leavePreviewMuted}>{t("Consultando saldos autorizados…")}</p>:
   state==="unavailable"?<p role="status" className={s.leavePreviewMuted}>{t("No pudimos consultar los saldos en este momento. Puedes revisarlos desde Time Off.")}</p>:
   <div className={s.leavePreviewGrid}>
    <div>
     <small>{t("Vacaciones disponibles")}</small>
     <strong>{snapshot?.vacationPolicies!==1?t(snapshot?.vacationPolicies?"Ver mis saldos":"Sin política asignada"):new Intl.NumberFormat(LANGUAGE_TAGS[locale],{maximumFractionDigits:2}).format(snapshot?.balance??0)+" "+t(units)}</strong>
     <span>{snapshot?.vacationPolicies&&snapshot.vacationPolicies>1?t("Hay varias políticas: consúltalas por separado"):t(snapshot?.policy?.name??"Consulta con tu empresa")}</span>
    </div>
    <div>
     <small>{t("Solicitudes recientes pendientes")}</small>
     <strong>{snapshot?.pending??0}</strong>
     <span>{t("En proceso de aprobación")}</span>
    </div>
   </div>}
 </section>;
}
