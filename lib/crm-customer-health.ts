/** Explainable, partial Harkat Customer 360 account-health index.
 * Evidence only. This is NOT a churn probability and is never a billing state.
 * Missing sources are excluded, never zeroed, and scores require >= 2 domains. */
import type {AdoptionResult} from './crm-customer-adoption';
import type {SupportHealth} from './crm-customer-support';
import type {CustomerCommercialSummary} from './crm-customer-commercial';
import type {CustomerPulseResult} from './crm-customer-pulse';

export type CustomerHealthStatus='insufficient'|'green'|'yellow'|'red';
export type CustomerHealthDomain={
 key:'adoption'|'support'|'commercial'|'experience';
 label:string;score:number|null;weight:number;
 evidence:string;
};
export type CustomerHealthSummary={
 status:CustomerHealthStatus;score:number|null;availableDomains:number;totalDomains:4;
 domains:CustomerHealthDomain[];reasons:string[];partial:true;
};
const clamp=(score:number)=>Math.max(0,Math.min(100,Math.round(score)));
export function customerHealthSummary(input:{
 adoption:AdoptionResult;support:SupportHealth;
 commercial:CustomerCommercialSummary|null;pulse:CustomerPulseResult;
}):CustomerHealthSummary{
 const {adoption,support,commercial,pulse}=input;
 const a=adoption.status==='unknown'||adoption.score===null?null:clamp(adoption.score);
 const s=support.status==='unknown'?null:
  support.status==='green'?100:support.status==='yellow'?55:10;
 let c:number|null=null;
 if(commercial){
  const contract=commercial.contractHealth;
  c=contract==='active'?90:contract==='due_soon'?55:
   contract==='expired'?15:contract==='inactive'?20:null;
  if(c!==null&&(commercial.overallocatedSeats??0)>0)c=Math.min(c,40);
 }
 const p=pulse.status==='reportable'&&pulse.csatAverage!==null&&pulse.npsScore!==null?
  clamp(((pulse.csatAverage-1)/4*100)*0.6+((pulse.npsScore+100)/2)*0.4):null;
 const domains:CustomerHealthDomain[]=[
  {key:'adoption',label:'Adopción observada',weight:35,score:a,
   evidence:a===null?'Sin acciones suficientes o fuente de uso incompleta':'Uso medido solo en módulos instrumentados'},
  {key:'support',label:'Soporte vinculado',weight:25,score:s,
   evidence:s===null?'Sin tickets verificados asociados':'Solo tickets vinculados explícitamente'},
  {key:'commercial',label:'Contrato interno',weight:25,score:c,
   evidence:c===null?'Vigencia contractual no verificable':'Vigencia interna y asientos, no cobros en Stripe'},
  {key:'experience',label:'Encuesta voluntaria',weight:15,score:p,
   evidence:p===null?'Sin al menos tres respuestas trimestrales':'CSAT/NPS agregados de quienes respondieron'},
 ];
 const known=domains.filter(d=>d.score!==null);
 const reasons:string[]=[];
 if(s!==null&&s<=10)reasons.push('Incidencias críticas de soporte vinculadas.');
 if(commercial?.contractHealth==='expired')reasons.push('El contrato interno tiene vigencia vencida.');
 if((commercial?.overallocatedSeats??0)>0)reasons.push('Membresías asignadas superan los asientos contratados.');
 if(a!==null&&a<35)reasons.push('Uso observado bajo en módulos instrumentados.');
 const base={availableDomains:known.length,totalDomains:4 as const,domains,reasons,partial:true as const};
 if(known.length<2)return {...base,score:null,status:'insufficient' as const};
 const weighted=known.reduce((n,d)=>n+d.score!*d.weight,0)/known.reduce((n,d)=>n+d.weight,0);
 const urgent=(s!==null&&s<=10)||commercial?.contractHealth==='expired';
 const score=urgent?Math.min(34,clamp(weighted)):clamp(weighted);
 const status:Exclude<CustomerHealthStatus,'insufficient'>=score>=70?'green':score>=40?'yellow':'red';
 return {...base,score,status};
}
