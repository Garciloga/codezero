import published from '../../position-curricula/published.json' with {type:'json'};
import {invalid,uuid,version,parseDraft,parseArchitect,type VacancyDraft,type Architect} from './domain.ts';
import {applicationStage} from './domain.ts';
export const VACANCY_ACTIONS=['create','save','submit','review','authorize','publish','close','revoke'] as const;
export type VacancyAction=typeof VACANCY_ACTIONS[number];
export type Command =
 | {action:'link_client';accountId:string;contactId:string|null}
 | {action:'vacancy';clientId:string;vacancyId:string;expectedVersion:number;requestId:string;operation:VacancyAction;
     payload:Partial<VacancyDraft>&{spec?:Architect;program_key?:string|null;evidence?:string}}
 | {action:'apply';clientId:string;vacancyId:string;candidateId:string}
 | {action:'move';clientId:string;applicationId:string;expectedVersion:number;requestId:string;toStage:ReturnType<typeof applicationStage>}
 | {action:'followup';accountId:string;requestId:string;body:string;next:string;at:string|null};
function bounded(v:unknown,max:number,min=0){if(typeof v!=='string'||v.trim().length<min||v.length>max)invalid();return v.trim();}
export function parseCommand(value:unknown):Command {
 if(!value||typeof value!=='object'||Array.isArray(value))invalid();
 const r=value as Record<string,unknown>;
 const keys=(allowed:string[])=>{if(Object.keys(r).some(k=>!allowed.includes(k)))invalid();};
 if(r.action==='link_client') {keys(['action','accountId','contactId']);return {action:r.action,accountId:uuid(r.accountId),contactId:r.contactId===null?null:uuid(r.contactId)};}
 if(r.action==='vacancy') {
  keys(['action','clientId','vacancyId','expectedVersion','requestId','operation','payload']);
  if(!(VACANCY_ACTIONS as readonly unknown[]).includes(r.operation))invalid();
  const operation=r.operation as VacancyAction;
  if(operation==='create'?r.expectedVersion!==0:!Number.isSafeInteger(r.expectedVersion)||(r.expectedVersion as number)<1)invalid();
  if(!r.payload||typeof r.payload!=='object'||Array.isArray(r.payload))invalid();
  const p=r.payload as Record<string,unknown>;
  let data:Extract<Command,{action:'vacancy'}>['payload']={};
  if(operation==='create'||operation==='save'){
   if(Object.keys(p).some(k=>!['title','openings','salary_min_cents','salary_max_cents','currency','spec','program_key'].includes(k)))invalid();
   const {spec,program_key,...draft}=p;
   if(program_key!==null&&(typeof program_key!=='string'||!published.some(row=>row.key===program_key)))invalid();
   data={...parseDraft(draft),spec:parseArchitect(spec),program_key:program_key as string|null};
  }else if(operation==='authorize'){
   if(Object.keys(p).some(k=>k!=='evidence'))invalid();data={evidence:bounded(p.evidence,500,5)};
  }else if(Object.keys(p).length)invalid();
  return {action:r.action,operation,clientId:uuid(r.clientId),vacancyId:uuid(r.vacancyId),expectedVersion:r.expectedVersion as number,requestId:uuid(r.requestId),payload:data};
 }
 if(r.action==='apply'){keys(['action','clientId','vacancyId','candidateId']);return {action:r.action,clientId:uuid(r.clientId),vacancyId:uuid(r.vacancyId),candidateId:uuid(r.candidateId)};}
 if(r.action==='move'){keys(['action','clientId','applicationId','expectedVersion','requestId','toStage']);return {action:r.action,clientId:uuid(r.clientId),applicationId:uuid(r.applicationId),expectedVersion:version(r.expectedVersion),requestId:uuid(r.requestId),toStage:applicationStage(r.toStage)};}
 if(r.action==='followup'){
  keys(['action','accountId','requestId','body','next','at']);
  const at=r.at===null?null:bounded(r.at,40,1);
  if(at&&(!/(Z|[+-]\d\d:\d\d)$/.test(at)||!Number.isFinite(Date.parse(at))))invalid();
  return {action:r.action,accountId:uuid(r.accountId),requestId:uuid(r.requestId),body:bounded(r.body,2000,1),next:bounded(r.next,300),at};
 }
 invalid();
}
