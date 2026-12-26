export const OPERATION_EVENTS:readonly string[];
export type OperationEvent={event:string;status:number;duration_ms:number;actor:string|null;tenant:string|null;environment:string;correlation_id:string;timestamp:string};
export function operationEvent(input:{event:string;status:number;durationMs:number;actor?:string|null;tenant?:string|null;environment?:string;key?:string;correlationId?:string},now?:Date):OperationEvent;
export function operationOutcome(response:Response):number;
export function observedHandler<T extends unknown[]>(handler:(...args:T)=>Promise<Response>,record:(status:number,duration:number)=>Promise<unknown>,clock?:()=>number):(...args:T)=>Promise<Response>;
export const OPERATION_ALERTS:Record<string,{threshold:number;windowMinutes:number;owner:string}>;
export function operationAlerts(rows:{event:string;failures:number;denied:number}[]):{event:string;kind:string;count:number;owner:string}[];
