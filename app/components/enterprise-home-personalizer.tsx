"use client";
import {useEffect,useState,type ReactNode} from "react";
import FirstVisitGuide from "./first-visit-guide";
import {useLanguage} from "./localization/provider";
import { Button } from "../ui";

type Audience="manager"|"company";
type Item="heatmap"|"coaching"|"roleProgress"|"quickLinks"|"impact"|"compact";
type Preferences=Record<Item,boolean>;
const DEFAULT:Preferences={heatmap:true,coaching:true,roleProgress:true,quickLinks:true,impact:true,compact:false};
const LABELS={
  es:{title:"Personalizar panel",heading:"Organiza tu vista",compact:"Vista compacta",heatmap:"Mapa de competencias",coaching:"Guion para reuniones 1:1",roleProgress:"Avance por puesto",quickLinks:"Accesos rápidos",impact:"Informe de impacto",reset:"Restablecer",note:"Solo cambia tu vista, no los datos de la empresa. Los indicadores críticos y alertas siempre permanecen visibles."},
  en:{title:"Customize dashboard",heading:"Organize your view",compact:"Compact layout",heatmap:"Competency heatmap",coaching:"1:1 meeting guide",roleProgress:"Progress by role",quickLinks:"Quick links",impact:"Impact report",reset:"Reset",note:"Only changes your view, never company data. Critical alerts and indicators remain visible."},
  pt:{title:"Personalizar painel",heading:"Organize sua visualização",compact:"Visualização compacta",heatmap:"Mapa de competências",coaching:"Guia de reuniões 1:1",roleProgress:"Avanço por função",quickLinks:"Acessos rápidos",impact:"Relatório de impacto",reset:"Restaurar",note:"Altera apenas sua visualização, não os dados da empresa. Indicadores e alertas críticos continuam visíveis."},
  fr:{title:"Personnaliser le tableau",heading:"Organiser votre vue",compact:"Vue compacte",heatmap:"Carte des compétences",coaching:"Guide des entretiens",roleProgress:"Avancement par poste",quickLinks:"Accès rapides",impact:"Rapport d’impact",reset:"Réinitialiser",note:"Seule votre vue change, jamais les données. Les alertes et indicateurs essentiels restent visibles."},
} as const;
function parse(value:unknown):Preferences{
  if(!value||typeof value!=="object"||Array.isArray(value))return {...DEFAULT};
  const v=value as Record<string,unknown>;
  return Object.fromEntries((Object.keys(DEFAULT) as Item[]).map(key=>[key,typeof v[key]==="boolean"?v[key]:DEFAULT[key]])) as Preferences;
}
function keyFor(view:Audience,organizationId:string){
  const account=document.documentElement.dataset.appearanceKey||"visitor";
  return "garciloga.enterprise.dashboard.v1:"+account+":"+encodeURIComponent(organizationId)+":"+view;
}
export default function EnterpriseHomePersonalizer({
  view,organizationId,children
}:{view:Audience;organizationId:string;children:ReactNode}){
  const {locale}=useLanguage();
  const w=LABELS[locale as keyof typeof LABELS]||LABELS.es;
  const [prefs,setPrefs]=useState<Preferences>(DEFAULT);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    try{setPrefs(parse(JSON.parse(localStorage.getItem(keyFor(view,organizationId))||"null")));}
    catch{setPrefs({...DEFAULT});}
    setReady(true);
  },[view,organizationId]);
  function save(next:Preferences){
    setPrefs(next);
    try{localStorage.setItem(keyFor(view,organizationId),JSON.stringify(next));}
    catch{/* Preferences remain usable in this tab. */}
  }
  const fields:Item[]=view==="manager"?["heatmap","coaching","compact"]:["roleProgress","quickLinks","impact","compact"];
  return <div className="gx-enterprise-layout" data-view={view}
    data-ux-heatmap={prefs.heatmap}
    data-ux-coaching={prefs.coaching}
    data-ux-role-progress={prefs.roleProgress}
    data-ux-quick-links={prefs.quickLinks}
    data-ux-impact={prefs.impact}
    data-ux-compact={prefs.compact}>
    <div className="gx-enterprise-layout-toolbar">
      <FirstVisitGuide audience={view} organizationId={organizationId}/>
      <details className="gx-enterprise-layout-settings">
        <summary>{w.title}</summary>
        <div className="gx-enterprise-layout-menu">
          <fieldset disabled={!ready}><legend>{w.heading}</legend>
            {fields.map(field=><label key={field}>
              <input type="checkbox" checked={prefs[field]}
                onChange={event=>save({...prefs,[field]:event.target.checked})}/>
              <span>{w[field]}</span>
            </label>)}
          </fieldset>
          <Button variant="secondary" onClick={()=>save({...DEFAULT})}>{w.reset}</Button>
          <p>{w.note}</p>
        </div>
      </details>
    </div>
    {children}
  </div>;
}
