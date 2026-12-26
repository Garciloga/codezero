import 'server-only';
import type {OpsContext} from './server';
import {createKnowledgeAdapter,knowledgeQuery} from './knowledge-adapter.mjs';

/** Consulta Knowledge con la sesión de la persona: la RLS decide qué artículos existen para ella. Nunca usa service_role. */
export function companyKnowledge(c:OpsContext){
 return createKnowledgeAdapter(async(terms,limit,mode)=>{
  const {data,error}=await c.supabase.from('business_ops_articles').select('id,organization_id,title,kind,department,body,status,visibility,current_version,review_due_at')
   .eq('organization_id',c.ctx.organizationId).eq('status','published')
   .textSearch('search',knowledgeQuery(terms,mode),{config:'simple'}).order('updated_at',{ascending:false}).limit(limit);
  if(error)throw Error('UNAVAILABLE');return data??[];
 });
}
