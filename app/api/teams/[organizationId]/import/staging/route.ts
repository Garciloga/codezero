import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsImportCompany} from '../../../../../../lib/operations-server';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {isUuid,trustedWorkspaceMutation} from '../../../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {processCompanyImportQueue} from '../../../../../../lib/company-import-queue';
import {after} from 'next/server';
const headers={'Cache-Control':'private, no-store'};
type Context={params:Promise<{organizationId:string}>};
export async function GET(req:Request,{params}:Context){
 const {organizationId:org}=await params,session=await operationsImportCompany(org);if(!session)return new Response(null,{status:404,headers});
 const page=Math.max(0,Math.min(1000,Number(new URL(req.url).searchParams.get('page'))||0));
 let query=createAdminSupabase().from('company_import_rows').select('id,batch_id,email,display_name,role,job_title,state,version,attempts,last_error,invitation_id,created_at,organization_invitations(accepted_at,expires_at)',{count:'exact'}).eq('organization_id',org).order('created_at',{ascending:false}).order('id').range(page*50,page*50+49);
 if(!session.manager)query=query.eq('created_by',session.user.id);
 const {data,error,count}=await query;if(error)return Response.json({error:'STAGING_UNAVAILABLE'},{status:503,headers});
 let pending=createAdminSupabase().from('company_import_rows').select('id',{count:'exact'}).eq('organization_id',org).in('state',['pending','failed']).order('created_at').limit(500);
 if(!session.manager)pending=pending.eq('created_by',session.user.id);
 const all=await pending;if(all.error)return Response.json({error:'STAGING_UNAVAILABLE'},{status:503,headers});
 const rows=(data??[]).map(row=>{const invitation=row.organization_invitations as unknown as {accepted_at:string|null;expires_at:string}|null;return {...row,state:invitation?.accepted_at?'accepted':invitation&&Date.parse(invitation.expires_at)<Date.now()&&row.state!=='cancelled'?'expired':row.state,organization_invitations:undefined}});
 return Response.json({rows,total:count,page,queueableIds:(all.data??[]).map(r=>r.id),queueableTotal:all.count},{headers});
}
export async function POST(req:Request,{params}:Context){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const {organizationId:org}=await params,session=await operationsImportCompany(org);if(!session)return new Response(null,{status:404});
 const rate=await consumeRateLimit('import-staging:'+session.user.id,40,600);if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,40000);}catch{return new Response(null,{status:413});}
 const action=String(form.get('action')),admin=createAdminSupabase();let result;
 if(action==='queue'){
  const ids=form.getAll('row_id').map(String);
  if(form.get('confirm')!=='1'||ids.length<1||ids.length>500||new Set(ids).size!==ids.length||ids.some(id=>!isUuid(id)))return new Response(null,{status:400});
  result=await admin.rpc('queue_company_import',{p_org:org,p_actor:session.user.id,p_rows:ids});
  // Durable approval survives a request interruption; this bounded first pass reduces waiting.
  if(!result.error)after(async()=>{try{await processCompanyImportQueue(3)}catch{console.error('{"type":"invitation_queue_unavailable"}')}});
 }else if(action==='edit'||action==='cancel'){
  const id=String(form.get('row_id')),version=Number(form.get('version')),email=String(form.get('email')??'').trim().toLowerCase(),name=String(form.get('display_name')??'').trim();
  if(!isUuid(id)||!Number.isSafeInteger(version)||version<1||name.length>120||/^[=+\-@\t\r]/.test(name))return new Response(null,{status:400});
  result=await admin.rpc('change_company_import_row',{p_org:org,p_actor:session.user.id,p_row:id,p_version:version,p_action:action,p_email:email,p_name:name});
 }else return new Response(null,{status:400});
 if(result.error)return Response.json({error:result.error.message?.includes('SEAT_LIMIT')?'SEAT_LIMIT':result.error.message?.includes('VERSION_CONFLICT')?'VERSION_CONFLICT':'CHANGE_REJECTED'},{status:409,headers});
 return Response.json({ok:true,queued:action==='queue'?result.data:undefined},{headers});
}
