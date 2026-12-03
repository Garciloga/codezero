/** Enterprise 860 · bloque 9: un lote que falló a la mitad se repara al reenviarse.
 * Las marcas ya guardadas regresan como DUPLICATE; sus sesiones se vuelven a proyectar
 * y, si alguna era una salida, se recalcula la jornada. */
export function sessionsToRepair(rows){
 const touched=new Set(),closed=new Set();
 for(const r of rows??[]){
  if(!r||r.verdict!=='ACCEPTED'||typeof r.work_session_id!=='string')continue;
  touched.add(r.work_session_id);
  if(r.punch_type==='CLOCK_OUT')closed.add(r.work_session_id);
 }
 return {touched:[...touched],closed:[...closed]};
}
/** Espera corta y creciente antes de reintentar tomar el turno de la persona. */
export const PUNCH_LOCK_WAITS_MS=[150,300,600,900];
export const PUNCH_LOCK_SECONDS=30;
/** Pausa del navegador antes de reintentar un lote ocupado (sin borrar la cola). */
export function busyRetryDelayMs(attempt){return Math.min(60_000,5_000*2**Math.max(0,Math.min(4,attempt)));}
