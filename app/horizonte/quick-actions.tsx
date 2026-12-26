"use client";
import Link from "next/link";
import LineIcon from "../components/line-icon";
import {quickActionsCopy,QUICK_ACTIONS} from "../../lib/horizonte/quick-actions";
import s from "./quick-actions.module.css";

/** Accesos a herramientas que ya existen en Pocket. No abre la cámara ni el micrófono: eso lo decide la persona en cada herramienta. */
export default function QuickActions({locale,onNavigate}:{locale:string;onNavigate:()=>void}){
 const t=quickActionsCopy(locale);
 return <div className={s.grid} role="group" aria-label={t.title}>
  {QUICK_ACTIONS.map(action=><Link key={action.id} prefetch={false} href={action.href} className={s.action} data-tone={action.tone} onClick={onNavigate}>
   <span><LineIcon kind={action.icon} size={24}/></span><strong>{t[action.id]}</strong></Link>)}
 </div>;
}
