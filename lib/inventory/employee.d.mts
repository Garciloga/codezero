type Rpc=(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error?:{code?:string}|null}>;
export const INCIDENT_KINDS:readonly string[];
export type Dossier={assets:{id:string;tag:string;name:string;serial:string|null;status:string;condition:string;parent_id:string|null}[];documents:{asset_id:string;asset_tag:string;kind:string;created_at:string;signature_status:string}[];incidents:{id:string;asset_tag:string;kind:string;description:string;created_at:string}[]};
export type ChecklistItem={key:string;label:string;detail:string;status:"done"|"pending"|"attention"};
export function reportIncident(rpc:Rpc,org:string,input:{asset_id:string;kind:string;description:string},requestId:string):Promise<{ok:true}|{ok:false;message:string}>;
export function parseDossier(data:unknown):Dossier;
export function buildChecklist(mode:"onboarding"|"offboarding",dossier:unknown):{items:ChecklistItem[];open:number;note:string};
