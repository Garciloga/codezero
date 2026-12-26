import {runV100Sandbox} from './sandbox';
export type V100LabResult=ReturnType<typeof runV100Sandbox>;
export type V100LabResponse={ok:true;result:V100LabResult}|{ok:false;message:string};
const SCENARIOS=new Set(['bilingual','contradiction','uncertainty','causal']);
// Advisory per-process cooldown only; not a distributed rate limiter.
let lastRun=0;
export async function runOwnerLab(scenario:unknown,deps:{enabled:()=>boolean;authorizeOwner:()=>Promise<void>}):Promise<V100LabResponse>{
 try{
  if(!deps.enabled())throw Error('DISABLED');
  await deps.authorizeOwner();
  if(typeof scenario!=='string'||!SCENARIOS.has(scenario))throw Error('INVALID_SCENARIO');
  const now=Date.now();if(now-lastRun<1000)return {ok:false,message:'Límite temporal de este proceso. Intenta otra vez.'};lastRun=now;
  const result=runV100Sandbox(scenario);
  if(result.executionAuthorized!==false||result.persistentActivation!==false||result.externalActions!==0)throw Error('UNSAFE_RESULT');
  return {ok:true,result};
 }catch{return {ok:false,message:'Laboratorio no disponible o solicitud no autorizada. No se realizaron operaciones reales.'};}
}
