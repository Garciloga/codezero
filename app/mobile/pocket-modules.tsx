"use client";
import Link from "next/link";
import {useId,useState} from "react";
import LineIcon from "../components/line-icon";
import s from "./mobile-workday.module.css";
import { Button } from "../ui";
import {useLanguage} from "../components/localization/provider";
import {modulesText} from "../../lib/horizonte/modules";
import {pocketTeamModules,type PocketTeamRole} from "../../lib/pocket/team-modules.mjs";
import {isWebOnlyMobileDestination} from "../../lib/mobile-operational-navigation";

type Entry={id:string;name:string;description:string;icon:string;href:string|null;category:"Jornada"|"Mi equipo"|"Desarrollo"|"Mi cuenta";unavailable?:string};

/** Navigation only. Server pages enforce session, tenant membership and module entitlements. */
export default function PocketModules({organizationId,paidTimeTracking,canViewTimeTracking,canViewTimeOff,canRequestTimeOff,canManageTimeOff,canEditTimeTracking=false,teamRole=null,inventoryAssets=false,inventoryOperations=false,searchable=false}:{
 organizationId:string|null;paidTimeTracking:boolean;canViewTimeTracking:boolean;canViewTimeOff:boolean;canRequestTimeOff:boolean;canManageTimeOff:boolean;canEditTimeTracking?:boolean;teamRole?:PocketTeamRole|null;inventoryAssets?:boolean;inventoryOperations?:boolean;searchable?:boolean;
}){
 const inputId=useId();
 const {locale}=useLanguage(),tr=modulesText(locale);
 const [query,setQuery]=useState("");
 const [category,setCategory]=useState<"Todos"|Entry["category"]>("Todos");
 const attendanceHref=organizationId&&canViewTimeTracking?"/asistencia?empresa="+encodeURIComponent(organizationId):null;
 const leaveHref=organizationId&&canViewTimeOff?"/time-off?empresa="+encodeURIComponent(organizationId)+"&origen=pocket":null;
 const documentsHref=organizationId?"/documentos?empresa="+encodeURIComponent(organizationId):null;
 const modules:Entry[]=[
  {id:"clock",name:"Clock In",description:"Entrada, pausas y salida de tu jornada.",icon:"clock",href:paidTimeTracking&&!canViewTimeTracking?null:"/mobile/jornada",unavailable:"Tu administrador restringió el acceso a asistencia",category:"Jornada"},
  {id:"time",name:"Time Tracking",description:"Asistencia e historial de horas.",icon:"history",href:attendanceHref,unavailable:"Requiere asistencia empresarial habilitada",category:"Jornada"},
  {id:"leave",name:"Time Off",description:canRequestTimeOff?"Vacaciones, permisos e incapacidades.":canManageTimeOff?"Consultar ausencias y resolver solicitudes.":"Saldos e historial de ausencias (solo consulta).",icon:"approval",href:leaveHref,unavailable:paidTimeTracking?"Necesitas una ficha de empleado autorizada":"Requiere Time Tracking empresarial",category:"Jornada"},
  {id:"expenses",name:"Gastos",description:"Registra gastos de trabajo, toma foto del recibo y envíalos a aprobación.",icon:"billing",href:organizationId?"/gastos?empresa="+encodeURIComponent(organizationId):null,unavailable:"Requiere una membresía empresarial activa",category:"Jornada"},
  {id:"trips",name:"Viajes",description:"Pide autorización para un viaje de trabajo y guarda su itinerario.",icon:"map",href:organizationId?"/viajes?empresa="+encodeURIComponent(organizationId):null,unavailable:"Requiere una membresía empresarial activa",category:"Jornada"},
  {id:"docs",name:"Documentos",description:"Tu expediente laboral, documentos publicados y firmas.",icon:"library",href:documentsHref,unavailable:"Requiere una membresía empresarial activa",category:"Jornada"},
  ...(organizationId&&inventoryAssets?[{id:"my-assets",name:"Mis activos",description:"Equipos, accesorios y responsivas asignados.",icon:"passport",href:"/inventario/mis-activos?empresa="+encodeURIComponent(organizationId),category:"Jornada" as const}]:[]),
  ...(organizationId&&(inventoryOperations||inventoryAssets)?[{id:"inventory",name:"Inventory 360°",description:"Existencias, conteos y captura provisional.",icon:"library",href:"/inventario?empresa="+encodeURIComponent(organizationId),category:"Jornada" as const}]:[]),
  {id:"prisma",name:"Prisma",description:"Tu mapa de decisiones y sus consecuencias.",icon:"prisma",href:"/mobile/decisiones",category:"Desarrollo"},
  {id:"progress",name:"Mi progreso",description:"Tus métricas y evolución personal.",icon:"analytics",href:"/mobile/progreso",category:"Desarrollo"},
  {id:"academy",name:"Academia",description:"Aprende y practica con tus programas.",icon:"academy",href:"/practicar",category:"Desarrollo"},
  {id:"notices",name:"Notificaciones",description:"Tareas, novedades y avisos.",icon:"bell",href:"/notifications",category:"Mi cuenta"},
 ];
 // Bloque 11: operaciones de personal visibles según el perfil; cada pantalla revalida el rol.
 modules.splice(4,0,...pocketTeamModules({organizationId,teamRole,canViewTimeTracking,canEditTimeTracking}).filter(module=>!isWebOnlyMobileDestination(module.href)));
 if(organizationId&&teamRole&&canViewTimeOff)modules.splice(4,0,{id:"leave-approvals",name:"Aprobaciones de ausencias",description:"Consulta y resuelve solicitudes según tus permisos.",icon:"approval",href:"/time-off/aprobaciones?empresa="+encodeURIComponent(organizationId),category:"Mi equipo"});
 const available=modules.filter((m):m is Entry & {href:string}=>Boolean(m.href&&!isWebOnlyMobileDestination(m.href)));
 const categories=(["Todos","Jornada","Mi equipo","Desarrollo","Mi cuenta"] as const).filter(c=>c==="Todos"||available.some(m=>m.category===c));
 const normalized=query.trim().toLocaleLowerCase(locale);
 const filtered=available.filter(m=>(category==="Todos"||m.category===category)
  &&(tr(m.name)+" "+tr(m.description)+" "+tr(m.category)).toLocaleLowerCase(locale).includes(normalized));
 return <div className={s.moduleBrowser}>
  {searchable&&<div className={s.moduleSearchWrap}>
   <label htmlFor={inputId}>{tr("Buscar módulo")}</label>
   <input id={inputId} type="search" inputMode="search" autoComplete="off" placeholder={tr("Buscar módulo…")} value={query} onChange={event=>setQuery(event.target.value)}/>
   <span className={s.searchCount} role="status">{filtered.length} {tr("de")} {available.length}</span>
  </div>}
  {searchable&&<div className={s.moduleFilters} role="group" aria-label={tr("Filtrar módulos por categoría")}>
   {categories.map(value=>
    <Button variant="secondary" key={value} aria-pressed={category===value} onClick={()=>setCategory(value)}>{tr(value)}</Button>)}
  </div>}
  <div className={s.moduleGrid}>
   {filtered.map(module=><Link key={module.id} prefetch={false} href={module.href} className={s.module}>
     <span className={s.moduleIcon}><LineIcon kind={module.icon} size={24}/></span>
     <strong>{tr(module.name)}</strong>
     <small>{tr(module.description)}</small>
     <span className={s.moduleArrow} aria-hidden="true">↗</span>
   </Link>)}
  </div>
  {filtered.length===0&&<p role="status" className={s.noModules}>{tr("No hay módulos que coincidan con tu búsqueda.")}</p>}
 </div>;
}
