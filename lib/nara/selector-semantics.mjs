// Explicit offline features, not an LLM or inferred personal attributes.
import {normalizeText} from './site-brain.mjs';
import {normalizedFaqTerms} from './faq-normalization.mjs';
export const SEMANTIC_SELECTOR_ENCODING='actions-audience-v1';
export function semanticSelectorTerms(text){
 const value=normalizeText(text),features=[...normalizedFaqTerms(text)].map(t=>'n:'+t);
 const add=(name,pattern)=>{if(pattern.test(value))features.push(name);};
 add('a:upload',/\b(?:subir|subo|sube|subes|agregar|agrego)\b/);
 add('a:sign',/\b(?:firmar|firmo|firma|firmas|firme)\b/);
 add('a:open',/\b(?:abrir|abre|abro|ver|veo|consultar|consulto)\b/);
 add('a:request',/\b(?:pedir|pido|solicitar|solicito|solicitud|peticion)\b/);
 add('a:approve',/\b(?:aprobar|apruebo|aprueba|autorizar|autorizo)\b/);
 add('a:receipt',/\b(?:acuse|confirmar recibo|confirmar la recepcion)\b/);
 add('a:fields',/\b(?:datos|informacion|muestra|contiene|incluye)\b/);
 add('o:proof',/\b(?:comprobante|comprobantes|constancia|constancias)\b/);
 add('o:document',/\b(?:documento|documentos|archivo|archivos|carpeta|carpetas|archivero)\b/);
 add('o:hours',/\b(?:horas extra|periodo|hoja de horas)\b/);
 add('r:others',/\b(?:mi equipo|del equipo|un colaborador|una persona|sus colaboradores|al colaborador)\b/);
 add('r:self',/\b(?:mi|mis|tu|tus) (?:carpeta|carpetas|documento|documentos|horas|perfil|solicitud|vacaciones)\b/);
 return features;
}
