import {notFound} from "next/navigation";
import published from "../../../lib/position-curricula/published.json";
import {POSITION_PROGRAMS,positionProgramTotals} from "../../../lib/position-curriculum";
import {localeContext} from "../../../lib/localization/server";
import {translatedMetadata} from "../../../lib/localization/metadata";
import {publicMetadata} from "../../../lib/public-metadata";
import {publicDiagnosticEnabled} from "../../../lib/public-diagnostic";
import LocalizedContent from "../../components/localization/server";
import PublicDiagnostic from "../../components/public-diagnostic";

export const dynamic="force-dynamic";
export async function generateMetadata(){
 if(!publicDiagnosticEnabled())return {title:"Garciloga",robots:{index:false,follow:false}};
 return translatedMetadata(publicMetadata("Diagnóstico inicial por puesto","Descubre en dos minutos por dónde conviene reforzar en tu programa de Garciloga.","/diagnostico"));
}
export default async function DiagnosticPage({searchParams}:{searchParams:Promise<{position?:string}>}){
 if(!publicDiagnosticEnabled())notFound();
 const {locale}=await localeContext(),{position}=await searchParams;
 const programs=published.map(entry=>{const program=POSITION_PROGRAMS[entry.key],totals=positionProgramTotals(program);
  return {key:entry.key,title:entry.title,lessons:totals.lessons,projects:totals.projects,levels:program.levels.map(l=>({number:l.number,title:l.title[locale]||l.title.es}))};});
 const initial=programs.some(p=>p.key===position)?position!:programs[0].key;
 return <main className="wrap program-catalog public-diagnostic">
  <LocalizedContent><header className="program-catalog-header"><span className="pill">Diagnóstico inicial</span><h1>Descubre por dónde empezar en tu puesto</h1>
   <p>Elige un programa y dinos qué tan cómodo te sientes hoy con cada etapa. En dos minutos sabrás dónde conviene reforzar y qué habrás practicado al terminar.</p>
   <p className="program-beta-notice" role="note">Es una autoevaluación orientativa: no califica, no certifica y no desbloquea niveles. Tus respuestas se quedan en este navegador; no las guardamos ni las enviamos.</p></header></LocalizedContent>
  <PublicDiagnostic programs={programs} initial={initial}/>
 </main>;
}

