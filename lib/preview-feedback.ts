import {SIMULATOR_SCENARIOS} from './situation-simulator.ts';
import {TOOL_LABS} from './tool-labs.ts';
import {TOOL_LABS_ADVANCED} from './tool-labs-advanced.ts';
import {ROLE_SKILLS} from './role-skills.ts';
import {validLocale} from './localization/shared.ts';
/**
 * Prefills the existing suggestions form when a learner reports an inconsistency in a preview.
 * Only whitelisted module/context keys are accepted; free text never comes from the URL.
 */
const MODULES:Record<string,{label:string;contexts:Record<string,string>}>={
 simulator:{label:'Simulador de situaciones',contexts:Object.fromEntries(SIMULATOR_SCENARIOS.map(s=>[s.key,s.title]))},
 'tool-labs':{label:'Laboratorios de herramientas',contexts:Object.fromEntries([...TOOL_LABS,...TOOL_LABS_ADVANCED].map(l=>[l.key,l.title]))},
 'role-skills':{label:'Formación por puesto',contexts:Object.fromEntries(ROLE_SKILLS.map(s=>[s.lab.key,s.lab.title]))},
};
export const PREVIEW_FEEDBACK_LABEL='¿Encontraste un error o algo confuso? Avísanos';
export function previewFeedbackHref(module:string,context:string,locale:string){
 return '/help/suggestions?'+new URLSearchParams({module,context,lang:locale}).toString();
}
export function previewFeedbackPrefill(module:unknown,context:unknown,locale:unknown){
 if(typeof module!=='string'||typeof context!=='string'||!Object.hasOwn(MODULES,module))return null;
 const entry=MODULES[module];if(!Object.hasOwn(entry.contexts,context))return null;
 const lang=validLocale(locale)?locale:'es';
 return {
  title:`Vista previa · ${entry.label} · ${entry.contexts[context]}`.slice(0,160),
  category:'contenido' as const,
  detail:`Módulo: ${entry.label}\nActividad: ${entry.contexts[context]} (${context})\nIdioma: ${lang}\nQué esperabas y qué ocurrió:\n`,
 };
}
