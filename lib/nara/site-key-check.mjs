/**
 * Pure helpers for the QA service-key preflight. They never receive or return
 * the key itself: only the HTTP status of a read-only request.
 */
import {approvedSiteLearningStorage,NARA_QA_SUPABASE_REF} from './site-storage-guard.mjs';

export function classifyKeyCheck(status){
  if(status===200)return {ok:true,verdict:'VALID',detail:'La clave secreta es válida para el proyecto QA y puede leer la tabla de Nara.'};
  if(status===401)return {ok:false,verdict:'INVALID_KEY',detail:'Supabase rechazó la clave (401): no es la clave secreta de este proyecto, está revocada o tiene caracteres de más.'};
  if(status===403)return {ok:false,verdict:'FORBIDDEN',detail:'La clave es reconocida pero sin permiso (403): probablemente es una clave pública (anon/publishable), no la secreta.'};
  if(status===404)return {ok:false,verdict:'TABLE_MISSING',detail:'La clave parece válida pero la tabla nara_site_pages no existe en este proyecto (404).'};
  return {ok:false,verdict:'UNEXPECTED',detail:'Respuesta inesperada ('+status+'). Reintenta o revisa el estado de Supabase.'};
}

/** Returns a safe, secret-free description of why the environment is not ready. */
export function keyCheckPreconditions(env){
  if(!approvedSiteLearningStorage(env))
    return {ready:false,reason:'El entorno no cumple el guardia de QA (URL de '+NARA_QA_SUPABASE_REF+', bandera Nara y claves presentes, sin VERCEL_ENV=production).'};
  return {ready:true,reason:null};
}
