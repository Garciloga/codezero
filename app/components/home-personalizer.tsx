"use client";
import {useEffect,useState,type ReactNode} from "react";
import {useLanguage} from "./localization/provider";
import FirstVisitGuide from "./first-visit-guide";

type MobileDensity = "compact" | "comfortable";
type MobilePriority = "action" | "summary";
type HomeLayout = {progress:boolean;quickLinks:boolean;details:boolean;compact:boolean;mobileDensity:MobileDensity;mobilePriority:MobilePriority};
const DEFAULT:HomeLayout={progress:true,quickLinks:true,details:true,compact:false,mobileDensity:"compact",mobilePriority:"action"};
const LABELS={
  es:{title:"Personalizar inicio",legend:"Elige qué mostrar",progress:"Avance de mi ruta",quickLinks:"Accesos rápidos",details:"Panel detallado",compact:"Vista compacta",reset:"Restablecer",hint:"Se guarda en este navegador para tu cuenta.",mobileTitle:"Tu espacio móvil",mobileDensityLabel:"Densidad",mobileDense:"Compacta: más información",mobileComfortable:"Cómoda: más separación",mobilePriorityLabel:"Acceso destacado",mobileAction:"Continuar mi ruta",mobileSummary:"Mi resumen y métricas"},
  en:{title:"Customize home",legend:"Choose what to show",progress:"Learning progress",quickLinks:"Quick links",details:"Detailed dashboard",compact:"Compact layout",reset:"Reset",hint:"Saved in this browser for your account.",mobileTitle:"Your mobile workspace",mobileDensityLabel:"Layout density",mobileDense:"Compact: more information",mobileComfortable:"Comfortable: more space",mobilePriorityLabel:"Featured shortcut",mobileAction:"Continue my learning",mobileSummary:"My summary and metrics"},
  pt:{title:"Personalizar início",legend:"Escolha o que mostrar",progress:"Progresso da rota",quickLinks:"Acessos rápidos",details:"Painel detalhado",compact:"Visualização compacta",reset:"Restaurar",hint:"Salvo neste navegador para sua conta.",mobileTitle:"Seu espaço móvel",mobileDensityLabel:"Densidade",mobileDense:"Compacta: mais informações",mobileComfortable:"Confortável: mais espaço",mobilePriorityLabel:"Atalho em destaque",mobileAction:"Continuar minha rota",mobileSummary:"Resumo e métricas"},
  fr:{title:"Personnaliser l’accueil",legend:"Choisissez les sections",progress:"Progression",quickLinks:"Accès rapides",details:"Tableau détaillé",compact:"Affichage compact",reset:"Réinitialiser",hint:"Enregistré dans ce navigateur pour votre compte.",mobileTitle:"Votre espace mobile",mobileDensityLabel:"Densité",mobileDense:"Compacte : plus d’informations",mobileComfortable:"Confortable : plus d’espace",mobilePriorityLabel:"Raccourci principal",mobileAction:"Poursuivre mon parcours",mobileSummary:"Mon résumé et mes indicateurs"},
} as const;
function parseHome(value:unknown):HomeLayout{
  if(!value||typeof value!=="object"||Array.isArray(value))return {...DEFAULT};
  const record=value as Record<string,unknown>;
  return {progress:typeof record.progress==="boolean"?record.progress:true,
    quickLinks:typeof record.quickLinks==="boolean"?record.quickLinks:true,
    details:typeof record.details==="boolean"?record.details:true,
    compact:typeof record.compact==="boolean"?record.compact:false,
    mobileDensity:record.mobileDensity==="comfortable"?"comfortable":"compact",
    mobilePriority:record.mobilePriority==="summary"?"summary":"action"};
}
function storageKey(){
  const account=document.documentElement.dataset.appearanceKey??"visitor";
  return "garciloga.home.layout.v1:"+account;
}
export default function HomePersonalizer({children}:{children:ReactNode}){
  const {locale}=useLanguage();
  const words=LABELS[locale as keyof typeof LABELS]??LABELS.es;
  const [preferences,setPreferences]=useState<HomeLayout>(DEFAULT);
  const [loaded,setLoaded]=useState(false);
  useEffect(()=>{
    try{setPreferences(parseHome(JSON.parse(localStorage.getItem(storageKey())??"null")));}
    catch{setPreferences({...DEFAULT});}
    setLoaded(true);
  },[]);
  function update(next:HomeLayout){
    setPreferences(next);
    try{localStorage.setItem(storageKey(),JSON.stringify(next));}
    catch{/* Private browsing: choices still apply for this session. */}
  }
  return <div className="gx-personalized-home"
    data-home-progress={preferences.progress}
    data-home-quick-links={preferences.quickLinks}
    data-home-details={preferences.details}
    data-home-compact={preferences.compact}
    data-mobile-density={preferences.mobileDensity}
    data-mobile-priority={preferences.mobilePriority}>
    <div className="gx-personalize-toolbar">
      <FirstVisitGuide/>
      <a className="gx-mobile-priority-shortcut"
        href={preferences.mobilePriority==="summary"?"#gx-home-overview":"#mission-title"}>
        {preferences.mobilePriority==="summary"?words.mobileSummary:words.mobileAction} ↓
      </a>
      <details className="gx-personalize-settings">
        <summary>{words.title}</summary>
        <div className="gx-personalize-options">
          <fieldset disabled={!loaded}><legend>{words.legend}</legend>
            {([
              ["progress",words.progress],
              ["quickLinks",words.quickLinks],
              ["details",words.details],
              ["compact",words.compact]
            ] as const).map(([field,label])=><label key={field}>
              <input type="checkbox" checked={preferences[field]}
                onChange={event=>update({...preferences,[field]:event.target.checked})}/>
              <span>{label}</span>
            </label>)}
          </fieldset>
          <div className="gx-mobile-preferences">
            <h3>{words.mobileTitle}</h3>
            <label><span>{words.mobileDensityLabel}</span>
              <select disabled={!loaded} value={preferences.mobileDensity} onChange={event=>update({...preferences,mobileDensity:event.target.value as MobileDensity})}>
                <option value="compact">{words.mobileDense}</option>
                <option value="comfortable">{words.mobileComfortable}</option>
              </select>
            </label>
            <label><span>{words.mobilePriorityLabel}</span>
              <select disabled={!loaded} value={preferences.mobilePriority} onChange={event=>update({...preferences,mobilePriority:event.target.value as MobilePriority})}>
                <option value="action">{words.mobileAction}</option>
                <option value="summary">{words.mobileSummary}</option>
              </select>
            </label>
          </div>
          <button type="button" onClick={()=>update({...DEFAULT})}>{words.reset}</button>
          <p>{words.hint}</p>
        </div>
      </details>
    </div>
    {children}
  </div>;
}
