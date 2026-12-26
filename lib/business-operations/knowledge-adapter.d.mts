import type {BusinessContextV1} from './contracts.mjs';
export const KNOWLEDGE_ADAPTER_VERSION:string;
export interface KnowledgeResult{id:string;title:string;kind:string;department:string|null;version:number;stale:boolean;coverage:number;excerpt:string;}
export type KnowledgeSearchMode='all'|'any';
export function questionTerms(question:unknown):string[];
export function accentVariants(term:string):string[];
export function knowledgeQuery(terms:string[],mode:KnowledgeSearchMode):string;
export function bestExcerpt(body:unknown,terms:string[],max?:number):string;
export function createKnowledgeAdapter(search:(terms:string[],limit:number,mode:KnowledgeSearchMode)=>Promise<any[]>):{version:string;query(ctx:BusinessContextV1,question:string,opts?:{limit?:number}):Promise<{version:string;results:KnowledgeResult[]}>};
