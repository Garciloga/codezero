import {NextResponse} from 'next/server';
import {opsContext} from '../../../../../../lib/business-operations/server';
import {companyKnowledge} from '../../../../../../lib/business-operations/knowledge-search';

export const dynamic='force-dynamic';
/** Búsqueda de Knowledge con la sesión de la persona; sólo publicado y visible. Nara usa el mismo adaptador en /api/nara/empresa. */
export async function GET(req:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId}=await params;
 const c=await opsContext(organizationId);if(!c)return new Response(null,{status:404});
 const q=(new URL(req.url).searchParams.get('q')??'').slice(0,300);
 try{return NextResponse.json(await companyKnowledge(c).query(c.ctx,q),{headers:{'Cache-Control':'private, no-store'}});}
 catch{return NextResponse.json({error:'UNAVAILABLE'},{status:503});}
}
