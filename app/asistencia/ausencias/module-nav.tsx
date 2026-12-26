import LocalizedServer from "../../components/localization/server";
import Link from "next/link";
import s from "./leave.module.css";
type Tab = "requests" | "approvals" | "policies" | "operations";
export function LeaveModuleNav({org,isManager,isAdmin,active}:{org:string;isManager:boolean;isAdmin:boolean;active:Tab}){
 const base="/time-off",query="?empresa="+encodeURIComponent(org);
 const links=[{key:"requests" as const,label:"Mis solicitudes",href:base+query},
 ...(isManager?[{key:"approvals" as const,label:"Aprobaciones",href:base+"/aprobaciones"+query}]:[]),
 ...(isAdmin?[{key:"policies" as const,label:"Políticas y configuración",href:base+"/configuracion"+query},
 {key:"operations" as const,label:"Operación y auditoría",href:base+"/operaciones"+query}]:[])];
 return <LocalizedServer><nav className={s.moduleNav} aria-label="Áreas de Time Off">
  {links.map(link=><Link key={link.key} className={link.key===active?s.moduleNavActive:s.moduleNavItem}
   data-web-only={link.key==="policies"||link.key==="operations"?"true":undefined} aria-current={link.key===active?"page":undefined} href={link.href}>{link.label}</Link>)}
 </nav></LocalizedServer>;
}
