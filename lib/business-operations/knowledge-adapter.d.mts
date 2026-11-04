import type {BusinessContextV1} from './contracts.mjs';
export const KNOWLEDGE_ADAPTER_VERSION:string;
export interface KnowledgeResult{id:string;title:string;kind:string;department:string|null;version:number;stale:boolean;excerpt:string;}
export function createKnowledgeAdapter(search:(terms:string[],limit:number)=>Promise<any[]>):{version:string;query(ctx:BusinessContextV1,question:string,opts?:{limit?:number}):Promise<{version:string;results:KnowledgeResult[]}>};
