// Adaptador para futuras consultas de Nara. NO importa Nara ni depende de una versión no certificada.
// Contrato: consulta sólo artículos publicados, vigentes y visibles para el contexto (RLS del usuario).
import {searchTerms,articleFreshness} from './domain.mjs';
export const KNOWLEDGE_ADAPTER_VERSION='business-ops-knowledge/1';

/**
 * @param {(terms:string[],limit:number)=>Promise<any[]>} search  función de búsqueda ya acotada por RLS del usuario
 */
export function createKnowledgeAdapter(search){
 return {
  version:KNOWLEDGE_ADAPTER_VERSION,
  async query(ctx,question,{limit=5}={}){
   if(!ctx?.organizationId)throw Error('CONTEXT_REQUIRED');
   const terms=searchTerms(question);
   if(!terms.length)return {version:KNOWLEDGE_ADAPTER_VERSION,results:[]};
   const rows=await search(terms,Math.min(Math.max(limit,1),10));
   const results=rows.filter(r=>r.organization_id===ctx.organizationId&&r.status==='published'&&r.visibility==='organization').map(r=>({
    id:r.id,title:r.title,kind:r.kind,department:r.department??null,version:r.current_version,
    stale:articleFreshness(r)==='stale',excerpt:String(r.body??'').replace(/\s+/g,' ').slice(0,400)}));
   return {version:KNOWLEDGE_ADAPTER_VERSION,results};
  }
 };
}
