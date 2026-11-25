type Rpc=(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error?:{code?:string}|null}>;
export type LifecycleKind="maintenance_schedule"|"maintenance_start"|"maintenance_complete"|"maintenance_cancel"|"retirement_request"|"retirement_approve"|"retirement_reject"|"retirement_cancel"|"reserve"|"release"|"fulfill"|"incident_resolve";
export type LifecycleCommand={kind:LifecycleKind;fields:Record<string,string|number>};
export type QueueKind="maintenance"|"loans"|"reservations"|"warranties"|"retirements"|"incidents";
export const MAINTENANCE:readonly string[];export const OUTCOME_CONDITIONS:readonly string[];export const DISPOSITIONS:readonly string[];
export function buildLifecycleCommand(kind:LifecycleKind,input:Record<string,unknown>):LifecycleCommand;
export function submitLifecycle(rpc:Rpc,org:string,command:LifecycleCommand,requestId:string):Promise<{ok:true;eventId:string;referenceId:string|null}|{ok:false;message:string}>;
export function readQueue(rpc:Rpc,org:string,location:string,scope:"assets"|"operations",kind:QueueKind,after?:string|null):Promise<{items:(Record<string,unknown>&{id:string})[];nextCursor:string|null}>;
