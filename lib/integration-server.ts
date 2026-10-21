import 'server-only';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {createAdminSupabase} from './admin';
import {companyContext} from './company-server';
import {actorFromMembership,createGarcilogaIntegrationRuntime} from './integration-engine/garciloga-runtime.mjs';

// F7 · Punto único de servidor para el motor original (lib/integration-engine). Apagado salvo flag.
export const integrationsEnabled=()=>process.env.GARCILOGA_INTEGRATIONS_ENABLED==='1';

let runtime:ReturnType<typeof createGarcilogaIntegrationRuntime>|null=null;
export function integrationRuntime(){
 runtime??=createGarcilogaIntegrationRuntime({client:createAdminSupabase()});
 return runtime;
}

/** Actor de integraciones solo desde la membresía verificada en servidor (Dueño, Admin o Gerente). */
export async function integrationMember(org:string){
 const session=await companyContext(org);
 if(!session)return null;
 const actor=actorFromMembership({organizationId:org,userId:session.user.id,role:session.membership.role});
 return actor?{session,actor}:null;
}

/** Worker: Bearer CRON_SECRET (Vercel Cron) o INTEGRATIONS_WORKER_SECRET (pg_cron), mínimo 32 caracteres. */
export function workerAuthorized(header:string|null){
 const token=header?.match(/^Bearer (.+)$/)?.[1];if(!token)return false;
 const digest=(v:string)=>createHmac('sha256','garciloga-worker').update(v).digest();
 return [process.env.CRON_SECRET,process.env.INTEGRATIONS_WORKER_SECRET]
  .some(secret=>typeof secret==='string'&&secret.length>=32&&timingSafeEqual(digest(secret),digest(token)));
}

/** Eventos del producto: nunca rompen el flujo principal. */
export async function publishIntegrationEvent(event:{tenantId:string,type:string,id:string,payload:Record<string,unknown>}){
 if(!integrationsEnabled())return;
 try{
  const result=await integrationRuntime().publishProductEvent(event);
  if(result.accepted&&result.runIds?.length)await integrationRuntime().runScheduledTick({signal:AbortSignal.timeout(20000)});
 }catch{/* compañía sin contrato o base no disponible: el flujo principal continúa */}
}
