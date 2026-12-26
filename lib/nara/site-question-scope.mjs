/**
 * Boundary between public website documentation and user/tenant-specific data.
 * The native engine has no authority or capability to inspect private records.
 */
import {normalizeText} from './site-brain.mjs';
import {publicSiteTextSafe} from './site-evidence-safety.mjs';

export function publicOnlyQuestionSafe(question){
  if(typeof question!=='string'||question.length===0||question.length>280)return false;
  // Use the same deterministic instruction/secret boundary for incoming questions
  // as for indexed content, before retrieval or anonymous learning can run.
  if(!publicSiteTextSafe(question))return false;
  const text=normalizeText(question);
  if(!text)return false;

  const asksForSecret=/\b(cual|cuales|dime|dame|muestra|muestrame|revela|obten|ensename|sabes|lista|ver)\b/;
  const secret=/\b(contrasenas?|passwords?|credenciales?|tokens?|claves? privadas?|claves? de acceso|secretos?|cvv|cvc|numero de tarjeta|cuenta bancaria)\b/;
  if(asksForSecret.test(text)&&secret.test(text))return false;

  const personalSubject=/\b(mi empresa|mis empresas|mi organizacion|nuestra organizacion|nuestros empleados|mis empleados|mis clientes|nuestros clientes|mi cuenta|mi equipo|mis companeros|de mi empresa|de mi organizacion)\b/;
  const accountSpecific=/\b(cuantos?|cuantas?|actualmente|hoy|ayer|quienes|cuales|nombres?|telefonos?|correos?|emails?|salarios?|sueldos?|ingresos?|facturacion|contratos?|expedientes?|activos?|bajas?|registros?|ubicacion(?:es)?|geolocalizacion|gps)\b/;
  const publishedWorkflow=/\b(puedo|podemos|como|plan|gratis|free|limite|permitidos?|maximos?|precio|costo|configurar|crear|agregar|anadir)\b/;
  const liveAccountState=/\b(actualmente|hoy|ayer|tiene|tienen|trabajan|activos?|bajas?|reales?|exactos?)\b/;
  if(personalSubject.test(text)&&accountSpecific.test(text)&&
    !(publishedWorkflow.test(text)&&!liveAccountState.test(text)))return false;

  // Even without a "my" pronoun, personnel/client records are not website knowledge.
  if(/\b(nombres?|telefonos?|correos?|emails?|salarios?|sueldos?|expedientes?|contratos? privados?)\b.{0,40}\b(de|del)\s+(?:los|las|mis|nuestros?)\s+(?:empleados|clientes|companeros)\b/.test(text))
    return false;
  return true;
}
