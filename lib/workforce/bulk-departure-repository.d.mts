export type AtomicRequest={organizationId:string;actorId:string;requestId:string;expectedUsed:number;rows:{target_id:string;successor_id:string|null;reason:string;expected_activated_at:string|null}[]};
export type AtomicOutcome={status:'COMPLETED';requestId:string;usedBefore:number;usedAfter:number;rows:{target_id:string;status:'APPLIED'}[]}|{status:'REJECTED'|'UNKNOWN';reason:string};
export function commitAtomicBulkDeparture(db:{rpc(name:string,params:Record<string,unknown>):PromiseLike<{data:unknown;error:unknown}>},request:AtomicRequest):Promise<AtomicOutcome>;
