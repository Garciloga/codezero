export type SimulationPayload={scenario:string;choices:number[];request_id:string};
export type SimulationReceipt={id:string;correct:number;total:number;replayed:boolean};
export type SimulationRequest={payload:SimulationPayload;promise:Promise<SimulationReceipt>};
/** Retries retain both request identity and the original choices, even after a local rewind. */
export function simulationRequest(requests:Map<string,SimulationRequest>,payload:SimulationPayload,send:(payload:SimulationPayload)=>Promise<SimulationReceipt>,retry=false){
 const previous=requests.get(payload.request_id);
 if(previous&&!retry)return previous;
 const original=previous?.payload??{...payload,choices:[...payload.choices]};
 const request={payload:original,promise:Promise.resolve().then(()=>send(original))};requests.set(payload.request_id,request);return request;
}
export async function sendSimulation(payload:SimulationPayload):Promise<SimulationReceipt>{
 const response=await fetch('/api/simulator/attempt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 if(!response.ok)throw Error('ATTEMPT_SAVE_FAILED');
 const data=await response.json();if(typeof data.id!=='string'||!Number.isInteger(data.correct)||!Number.isInteger(data.total)||data.total<1||data.correct<0||data.correct>data.total||typeof data.replayed!=='boolean')throw Error('INVALID_RECEIPT');return data;
}
