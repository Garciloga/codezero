import Link from "next/link";
import LocalizedServer from "../../components/localization/server";
import { ClipboardCheck, Settings2, ShieldCheck, Users, CalendarDays, Clock3, Layers, BookOpen, ArrowRight, GitBranch, FileCheck2, UserRoundCog } from "lucide-react";
import e from "./admin-executive.module.css";

type Area="approvals"|"policies"|"operations";
const settings={
 approvals:{title:"Aprobaciones y delegaciones",description:"Gestiona las solicitudes de tu equipo y asegura la continuidad de las aprobaciones.",eyebrow:"CENTRO DE APROBACIONES",icon:ClipboardCheck},
 policies:{title:"Políticas y configuración",description:"Personaliza los derechos, tipos de ausencia, reglas de acumulación y asignaciones de tu empresa.",eyebrow:"CENTRO DE CONFIGURACIÓN",icon:Settings2},
 operations:{title:"Operación y auditoría",description:"Revisa evidencias, calendarios, cambios de horario y responsables con trazabilidad.",eyebrow:"CENTRO DE CONTROL",icon:ShieldCheck},
};
export function LeaveAdminHero({area,org,organizationName}:{area:Area;org:string;organizationName:string}){
 const cfg=settings[area],Icon=cfg.icon;
 return <LocalizedServer><header className={e.hero}>
  <div className={e.heroText}><span className={e.heroIcon}><Icon size={35} aria-hidden="true"/></span><div><p className={e.eyebrow}>{cfg.eyebrow} · <span translate="no">{organizationName}</span></p><h1>{cfg.title}</h1><p>{cfg.description}</p></div></div>
  <div className={e.art} aria-hidden="true"><div className={e.artHalo}/><Icon strokeWidth={1.35} size={88}/><span><CheckMark/></span></div>
  <Link className={e.heroLink} href={"/time-off?empresa="+encodeURIComponent(org)}>Volver a vacaciones y ausencias <ArrowRight size={16}/></Link>
 </header></LocalizedServer>
}
function CheckMark(){return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m5 12 4 4L19 6" strokeLinecap="round" strokeLinejoin="round"/></svg>}
export function LeaveAdminShortcuts({area,org,canEdit=true}:{area:Area;org:string;canEdit?:boolean}){
 const items=area==="approvals"?[
 {title:"Solicitudes por aprobar",detail:"Revisa las etapas asignadas a ti",href:"#leave-approval-inbox",icon:ClipboardCheck},
 ...(canEdit?[{title:"Delegaciones temporales",detail:"Asigna cobertura durante una ausencia",href:"#leave-delegations",icon:Users}]:[]),
 ]:area==="policies"?[
 {title:"Tipos de ausencia",detail:"Catálogo de plantillas",href:"#absence-types-heading",icon:Layers},
 {title:"Constructor de políticas",detail:"Derechos, ciclos y reglas",href:"#policy-editor",icon:Settings2},
 {title:"Asignaciones",detail:"Políticas por colaborador",href:"#leave-assignments",icon:Users},
 {title:"Devengos",detail:"Registro de beneficios",href:"#leave-accrual",icon:Clock3},
 {title:"Flujo de aprobación",detail:"Configura los responsables",href:"/asistencia/configuracion?empresa="+encodeURIComponent(org)+"#aprobaciones",icon:GitBranch},
 ]:[
 {title:"Conciliación",detail:"Evidencia de presencia y permisos",href:"#leave-reconciliation",icon:FileCheck2},
 {title:"Calendarios festivos",detail:"País, región y versiones",href:"#leave-holidays",icon:CalendarDays},
 {title:"Cambios de horario",detail:"Propuestas y revisiones",href:"#leave-shift-changes",icon:BookOpen},
 {title:"Reasignación",detail:"Continuidad de aprobaciones",href:"#leave-reassignment",icon:UserRoundCog},
 ];
 return <LocalizedServer><nav className={e.shortcuts} aria-label="Accesos de gestión">{items.map(({icon:Icon,...item})=><Link key={item.href} href={item.href} className={e.shortcut}><span className={e.shortIcon}><Icon size={22}/></span><span><strong>{item.title}</strong><small>{item.detail}</small></span><ArrowRight size={15} aria-hidden="true"/></Link>)}</nav></LocalizedServer>
}
