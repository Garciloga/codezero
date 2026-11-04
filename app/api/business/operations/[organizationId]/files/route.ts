import {NextResponse} from 'next/server';
import {opsContext,visibleResource,storeOpsFile,removeOpsFile,signedOpsUrl,errorCode,type ResourceType} from '../../../../../../lib/business-operations/server';
import {trustedWorkspaceMutation,isUuid} from '../../../../../../lib/workspace-sandbox';

export const dynamic='force-dynamic';
const PATH=/^[0-9a-f-]{36}\/[a-z_]+\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;
const back=(req:Request,root:string,raw:unknown,code:string|null)=>{
 let b=typeof raw==='string'&&raw.startsWith(root)&&!raw.includes('//')&&!raw.includes('..')?raw:root;b=b.split(/[?#]/)[0];
 return NextResponse.redirect(new URL(b+(code?'?error='+code:'?ok=1'),req.url),303);
};

/** Subida: verifica origen, contexto en servidor y visibilidad del recurso (RLS) antes de guardar. */
export async function POST(req:Request,{params}:{params:Promise<{organizationId:string}>}){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const {organizationId}=await params;
 const c=await opsContext(organizationId);if(!c)return new Response(null,{status:404});
 const root=`/business/operations/${c.ctx.organizationId}`;
 let form:FormData;try{form=await req.formData();}catch{return back(req,root,null,'INVALID_FILE');}
 const target=form.get('target'),rtype=String(form.get('resource_type')??''),rid=String(form.get('resource_id')??''),file=form.get('file');
 if(!(file instanceof File)||!isUuid(rid))return back(req,root,form.get('back'),'INVALID_FILE');
 let stored:{path:string;name:string}|null=null;
 try{
  if(target==='handoff_item'){
   if(!await visibleResource(c,'handoff',rid))throw Error('NOT_FOUND');
   stored=await storeOpsFile(c,'handoff',rid,file);
   const label=String(form.get('label')??'').trim().slice(0,300)||stored.name;
   const r=await c.supabase.from('business_ops_handoff_items').insert({organization_id:c.ctx.organizationId,handoff_id:rid,kind:'file',label,storage_path:stored.path,file_name:stored.name});
   if(r.error)throw Error(errorCode(r.error));
  }else if(target==='comment'){
   if(!['handoff','task','article','onboarding'].includes(rtype)||!await visibleResource(c,rtype as ResourceType,rid))throw Error('NOT_FOUND');
   stored=await storeOpsFile(c,rtype as ResourceType,rid,file);
   const body=String(form.get('label')??'').trim().slice(0,4000)||stored.name;
   const r=await c.supabase.from('business_ops_comments').insert({organization_id:c.ctx.organizationId,resource_type:rtype,resource_id:rid,body,storage_path:stored.path,file_name:stored.name,author_id:c.ctx.actorId});
   if(r.error)throw Error(errorCode(r.error));
  }else if(target==='evidence'){
   const task=await c.supabase.from('business_ops_onboarding_tasks').select('id').eq('id',rid).eq('organization_id',c.ctx.organizationId).maybeSingle();
   if(task.error||!task.data)throw Error('NOT_FOUND');
   stored=await storeOpsFile(c,'onboarding_task',rid,file);
   const r=await c.supabase.from('business_ops_onboarding_tasks').update({evidence_path:stored.path,evidence_name:stored.name}).eq('id',rid).select('id');
   if(r.error||!r.data?.length)throw Error(r.error?errorCode(r.error):'FORBIDDEN');
  }else throw Error('INVALID_INPUT');
  return back(req,root,form.get('back'),null);
 }catch(e){
  if(stored)await removeOpsFile(stored.path).catch(()=>{});
  return back(req,root,form.get('back'),e instanceof Error&&/^[A-Z_]+$/.test(e.message)?e.message:'UNAVAILABLE');
 }
}

/** Descarga: sólo si un registro visible para el usuario (RLS) referencia la ruta. URL firmada de 60 s. */
export async function GET(req:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId}=await params;
 const c=await opsContext(organizationId);if(!c)return new Response(null,{status:404});
 const url=new URL(req.url),path=url.searchParams.get('path')??'';
 if(!PATH.test(path)||!path.startsWith(c.ctx.organizationId+'/'))return new Response(null,{status:404});
 const org=c.ctx.organizationId;
 const [a,b,d]=await Promise.all([
  c.supabase.from('business_ops_handoff_items').select('file_name').eq('organization_id',org).eq('storage_path',path).maybeSingle(),
  c.supabase.from('business_ops_comments').select('file_name').eq('organization_id',org).eq('storage_path',path).maybeSingle(),
  c.supabase.from('business_ops_onboarding_tasks').select('evidence_name').eq('organization_id',org).eq('evidence_path',path).maybeSingle()]);
 const name=a.data?.file_name??b.data?.file_name??d.data?.evidence_name;
 if(!name)return new Response(null,{status:404});
 const signed=await signedOpsUrl(path,name);
 if(!signed)return new Response(null,{status:503});
 return NextResponse.redirect(signed,{status:303,headers:{'Cache-Control':'private, no-store'}});
}
