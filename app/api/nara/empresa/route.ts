import {createServerSupabase} from '../../../../lib/supabase-server';
import {boundedJson} from '../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {assessNaraInput} from '../../../../lib/nara-input-safety.mjs';
import {opsContext} from '../../../../lib/business-operations/server';
import {companyKnowledge} from '../../../../lib/business-operations/knowledge-search';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const respond=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}});

/**
 * Nara de empresa: responde con extractos literales de Knowledge que la persona ya puede ver.
 * Es una ruta aparte de la Nara pública (/api/nara/conocimiento), que no conoce estas tablas.
 * No usa service_role para leer artículos ni guarda la pregunta: tampoco como «pregunta sin respuesta».
 */
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return respond({error:'FORBIDDEN'},403);
 const {data:{user},error}=await (await createServerSupabase()).auth.getUser();
 if(error||!user)return respond({error:'UNAUTHORIZED'},401);
 let body:unknown;
 try{body=await boundedJson(req,1500);}catch{return respond({error:'INVALID_BODY'},400);}
 const {organizationId,question}=(body??{}) as {organizationId?:unknown;question?:unknown};
 // Membresía activa y módulo habilitado para esa empresa. 404: no se confirma si la empresa existe.
 const c=typeof organizationId==='string'?await opsContext(organizationId):null;
 if(!c)return respond({error:'NOT_FOUND'},404);
 try{
  if(!(await consumeRateLimit('nara-company-knowledge:'+user.id,30,600)).allowed)return respond({error:'RATE_LIMITED'},429);
  if(!assessNaraInput(question).allowed)return respond({error:'INVALID_OR_SENSITIVE_QUESTION'},400);
  const {results}=await companyKnowledge(c).query(c.ctx,question as string,{limit:3});
  const base={engine:'business-knowledge-extractive',generative:false,provenance:'company_published_articles_visible_to_user'};
  if(!results.length)return respond({...base,status:'insufficient_evidence',answers:[]});
  return respond({...base,status:'grounded_excerpt',answers:results.map(r=>({title:r.title,excerpt:r.excerpt,version:r.version,stale:r.stale,
   url:`/business/operations/${c.ctx.organizationId}/knowledge/${r.id}`}))});
 }catch{return respond({error:'KNOWLEDGE_UNAVAILABLE'},503);}
}
