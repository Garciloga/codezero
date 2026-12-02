"use client";
import {useId,useState,type ReactNode} from "react";
import LineIcon from "../components/line-icon";
const copy={
 es:{open:"Ver tablero completo",close:"Ocultar tablero completo",detail:"Aprendizaje, competencias y herramientas"},
 en:{open:"View full dashboard",close:"Hide full dashboard",detail:"Learning, skills and tools"},
 pt:{open:"Ver painel completo",close:"Ocultar painel completo",detail:"Aprendizado, competências e ferramentas"},
 fr:{open:"Voir le tableau complet",close:"Masquer le tableau complet",detail:"Apprentissage, compétences et outils"},
};
export default function MobileHrDashboard({compact,locale,children}:{compact:boolean;locale:keyof typeof copy;children:ReactNode}){
 const [expanded,setExpanded]=useState(false);
 const id=useId();
 if(!compact)return <>{children}</>;
 const t=copy[locale];
 return <div className="inicio-hr-dashboard" data-expanded={expanded?"true":"false"}>
  <button type="button" className="inicio-hr-dashboard-toggle" aria-expanded={expanded} aria-controls={id} onClick={()=>setExpanded(!expanded)}>
   <span><strong>{expanded?t.close:t.open}</strong><small>{t.detail}</small></span><LineIcon kind="modules" size={20}/>
  </button>
  <div id={id} className="inicio-hr-dashboard-content">{children}</div>
 </div>;
}
