import {NextResponse} from 'next/server';
import {opsContext} from '../../../../../../lib/business-operations/server';
import {createKnowledgeAdapter} from '../../../../../../lib/business-operations/knowledge-adapter.mjs';

export const dynamic='force-dynamic';
/** Punto de consulta para el futuro adaptador de Nara. Lectura con RLS del usuario; sólo publicado y visible. */
export async function GET(req:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId}=await params;
 const c=await opsContext(organizationId);if(!c)return new Response(null,{status:404});
 const q=(new URL(req.url).searchParams.get('q')??'').slice(0,300);
 const adapter=createKnowledgeAdapter(async(terms,limit)=>{
  const {data,error}=await c.supabase.from('business_ops_articles').select('id,organization_id,title,kind,department,body,status,visibility,current_version,review_due_at')
   .eq('organization_id',c.ctx.organizationId).eq('status','published').eq('visibility','organization')
   .textSearch('search',terms.map(w=>w+':*').join(' & '),{config:'simple'}).limit(limit);
  if(error)throw Error('UNAVAILABLE');return data??[];
 });
 try{return NextResponse.json(await adapter.query(c.ctx,q),{headers:{'Cache-Control':'private, no-store'}});}
 catch{return NextResponse.json({error:'UNAVAILABLE'},{status:503});}
}
