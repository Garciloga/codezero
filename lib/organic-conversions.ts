import {CRM_STAGES,CRM_STAGE_LABELS,isCrmStage,type CrmStage} from './crm.ts';
import type {IntakeRow} from './crm-leads.ts';

/** A snapshot of currently recorded CRM stages for the unique accounts
 * represented by the sampled web inquiries. Stages are not meetings
 * attended, transactions captured, nor an attributable revenue report. */
export function webLeadFunnel(
 inquiries:readonly Pick<IntakeRow,'channel'|'account_id'>[],
 accounts:readonly {id:string;stage:string}[],
 sampleLimited=false,
){
 const ids=new Set(inquiries.filter(x=>x.channel==='web').map(x=>x.account_id).filter(Boolean));
 const stageOf=new Map(accounts.map(x=>[x.id,x.stage]));
 const stages=Object.fromEntries(CRM_STAGES.map(stage=>[stage,0])) as Record<CrmStage,number>;
 let unavailable=0;
 for(const id of ids){
  const stage=stageOf.get(id);
  if(!isCrmStage(stage)){unavailable++;continue;}
  stages[stage]++;
 }
 const known=ids.size-unavailable;
 return {
  accounts:ids.size,
  known,
  unavailable,
  stages,
  labels:CRM_STAGE_LABELS,
  // This indicates where these accounts currently appear in the pipeline;
  // it is not a historical event count or sales conversion rate.
  inConversation:stages.contacted+stages.demo+stages.proposal,
  open:stages.lead+stages.contacted+stages.demo+stages.proposal,
  closedWon:stages.won,
  closedLost:stages.lost,
  partial:sampleLimited||unavailable>0,
 };
}
