import {createHmac,randomUUID} from 'node:crypto';
export const OPERATION_EVENTS=Object.freeze(['invitation','team','progress','ticket','storage','webhook','session','registration','runtime','operations','backup','integrity','payment']);
export function operationEvent({event,status,durationMs,actor=null,tenant=null,environment='unknown',key,correlationId=randomUUID()},now=new Date()){
 if(!OPERATION_EVENTS.includes(event)||!Number.isInteger(status)||status<100||status>599)throw Error('INVALID_OPERATION_EVENT');
 const pseudonym=value=>typeof value==='string'&&value&&key?createHmac('sha256',key).update(value).digest('hex').slice(0,32):null;
 return Object.freeze({event,status,duration_ms:Math.min(3600000,Math.max(0,Math.round(durationMs)||0)),actor:pseudonym(actor),tenant:pseudonym(tenant),environment:['production','preview','development'].includes(environment)?environment:'unknown',correlation_id:correlationId,timestamp:now.toISOString()});
}
export function operationOutcome(response){
 // Forms report failures through redirects; never retain their URL, query or body.
 const location=response.headers.get('location');
 if(response.status>=300&&response.status<400&&location){
  const url=new URL(location,'https://local.invalid');
  if(url.pathname==='/login')return 401;
  const result=url.searchParams.get('created')??url.searchParams.get('result');
  if(result&&['error','storage','FAILED','failed'].includes(result))return 503;
  if(result&&['image','invalid','OWNER','SELF','INACTIVE','SUCCESSOR_INVALID'].includes(result))return 400;
 }
 return response.status;
}
/** Telemetry failures cannot replace a customer's response or mask the original error. */
export function observedHandler(handler,record,clock=Date.now){
 return async function(...args){const start=clock();let status=500;try{const response=await handler(...args);status=operationOutcome(response);return response;}finally{try{await record(status,Math.max(0,clock()-start));}catch{/* isolated from business writes */}}};
}
export const OPERATION_ALERTS=Object.freeze({failure:{threshold:5,windowMinutes:15,owner:'Ingeniería'},denied:{threshold:10,windowMinutes:15,owner:'Seguridad'},backup:{threshold:1,windowMinutes:15,owner:'Operación'},integrity:{threshold:1,windowMinutes:15,owner:'Ingeniería'},payment:{threshold:1,windowMinutes:15,owner:'Finanzas'}});
export function operationAlerts(rows){return rows.flatMap(r=>{
 const fail=Number(r.failures),denied=Number(r.denied),severe=['backup','integrity','payment'].includes(r.event);
 const alerts=[];if(fail>=(severe?1:5))alerts.push({event:r.event,kind:'failure',count:fail,owner:OPERATION_ALERTS[r.event]?.owner??'Ingeniería'});
 if(denied>=10)alerts.push({event:r.event,kind:'denied',count:denied,owner:'Seguridad'});return alerts;
});}
