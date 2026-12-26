import {globallyDisabled,talentGloballyEnabled,type FlagEnv} from '../core/flags.ts';
/** Contract adoption and runtime gates are explicit; neither enables a tenant automatically. */
export function integrationEnabled(env:FlagEnv):boolean {
 const off=globallyDisabled(env);
 return talentGloballyEnabled(env)&&env.TALENT_INTEGRATION_ENABLED==='1'
  &&env.TALENT_INTEGRATION_SCHEMA_APPROVED==='1.2.0'
  &&(env.VERCEL_ENV!=='production'||(env.TALENT_PRODUCTION_ENABLED==='1'&&env.TALENT_LIVE_SCHEMA_APPROVED==='1.0.0'))&&!off.has('talent.core')&&!off.has('talent.integration');
}
export type HireConfirmation={eventId:string;projectId:string;projectVersion:number;startDate:string;evidence:string;requestId:string};
export type HiringQueueItem={eventId:string;offerId:string;vacancyId:string;clientId:string;vacancy:string;candidate:string;startDate:string|null;placementId:string|null;memberReady:boolean};
export function hireConfirmation(input:unknown):HireConfirmation {
 const c=input as HireConfirmation;
 const uuid=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
 if(!c||Object.keys(c).some(k=>!['eventId','projectId','projectVersion','startDate','evidence','requestId'].includes(k))
  ||!uuid(c.eventId)||!uuid(c.projectId)||!uuid(c.requestId)||!Number.isSafeInteger(c.projectVersion)||c.projectVersion<1
  ||typeof c.startDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(c.startDate)||!Number.isFinite(Date.parse(c.startDate))
  ||new Date(c.startDate).toISOString().slice(0,10)!==c.startDate||typeof c.evidence!=='string'||c.evidence.trim().length<5||c.evidence.length>1000)
  throw Error('TALENT_INVALID_INPUT');
 return {...c,evidence:c.evidence.trim()};
}
