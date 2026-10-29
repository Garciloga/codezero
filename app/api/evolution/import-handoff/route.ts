import 'server-only';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {boundedJson} from '../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {evolutionFeatureEnabled} from '../../../../lib/roadmap-foundations/evolution-feature-policy';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const fail=(code:string,status:number)=>Response.json({error:code},{status,
 headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const ok=(payload:Record<string,unknown>,status=200)=>Response.json(payload,{status,
 headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const enabled=()=>evolutionFeatureEnabled('F4')&&
 process.env.GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL==='1'&&
 process.env.GARCILOGA_EVOLUTION_IMPORT_STAGE_WRITES==='1'&&
 process.env.GARCILOGA_EVOLUTION_IMPORT_HANDOFF_REVIEW==='1';

async function memberOwnerAdmin(org:string){
 const session=await workspaceUser();
 if(!session)return null;
 const [{data:membership,error:me},{data:company,error:ce}]=await Promise.all([
  session.supabase.from('organization_memberships')
   .select('user_id,organization_id,role,active')
   .eq('user_id',session.user.id).eq('organization_id',org)
   .eq('active',true).maybeSingle(),
  session.supabase.from('organizations')
   .select('id,active').eq('id',org).eq('active',true).maybeSingle(),
 ]);
 if(me||ce)throw Error('AUTH_DEPENDENCY_UNAVAILABLE');
 if(!membership||!company||membership.user_id!==session.user.id||
  membership.organization_id!==org||membership.active!==true||
  company.id!==org||company.active!==true||
  !['owner','admin'].includes(membership.role))return null;
 return session;
}
function receipt(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const raw=value as Record<string,unknown>;
 if(!isUuid(raw.batchId)||typeof raw.status!=='string'||
  !['not_prepared','pending_review','approved_for_future_activation',
    'rejected','voided'].includes(raw.status)||
  typeof raw.revision!=='number'||!Number.isSafeInteger(raw.revision)||
  raw.revision<0||raw.revision>3||
  typeof raw.rowCount!=='number'||!Number.isSafeInteger(raw.rowCount)||
  raw.rowCount<0||raw.rowCount>100||
  raw.activationEnabled!==false||raw.invited!==0||raw.assigned!==0)
   return null;
 if(raw.reviewValid!==undefined&&typeof raw.reviewValid!=='boolean')return null;
 return {
  batchId:raw.batchId,status:raw.status,revision:raw.revision,
  rowCount:raw.rowCount,reviewValid:raw.reviewValid===true,
  activationEnabled:false,invited:0,assigned:0,
 };
}
const rpcError=(error:{code?:string}|null|undefined)=>{
 if(error?.code==='42501')return fail('NOT_FOUND',404);
 if(['23505','40001','23514'].includes(error?.code??''))return fail('CONFLICT',409);
 if(['22023','22P02'].includes(error?.code??''))return fail('INVALID_REQUEST',422);
 return fail('UNAVAILABLE',503);
};

/**
 * A separate HANDOFF review is not permission to activate accounts.
 * Both operations use service_role RPC only AFTER a verified server session.
 * No invite, queue, Auth, entitlement or learning-position writer exists here.
 */
export async function GET(req:Request){
 if(!enabled())return fail('NOT_FOUND',404);
 let org:string|null,batch:string|null;
 try{
  const u=new URL(req.url);
  org=u.searchParams.get('organization_id');
  batch=u.searchParams.get('batch_id');
 }catch{return fail('INVALID_REQUEST',400)}
 if(!isUuid(org)||!isUuid(batch))return fail('INVALID_REQUEST',400);
 let session:Awaited<ReturnType<typeof memberOwnerAdmin>>;
 try{session=await memberOwnerAdmin(org)}catch{return fail('UNAVAILABLE',503)}
 if(!session)return fail('NOT_FOUND',404);
 const limiter=await consumeRateLimit('evolution-handoff-read:'+session.user.id,12,300)
  .catch(()=>null);
 if(!limiter)return fail('UNAVAILABLE',503);
 if(!limiter.allowed)return fail('RATE_LIMITED',429);
 const {data,error}=await createAdminSupabase().rpc('evolution_import_handoff_read',{
  p_org:org,p_actor:session.user.id,p_batch:batch,
 });
 if(error)return rpcError(error);
 const clean=receipt(data);
 return clean&&clean.batchId===batch?ok(clean):fail('UNAVAILABLE',503);
}

export async function POST(req:Request){
 if(!enabled())return fail('NOT_FOUND',404);
 if(!trustedWorkspaceMutation(req)||
   req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json')
  return fail('FORBIDDEN',403);
 let input:unknown;
 try{input=await boundedJson(req,2048)}catch{return fail('INVALID_REQUEST',400)}
 if(!input||typeof input!=='object'||Array.isArray(input))
  return fail('INVALID_REQUEST',400);
 const body=input as Record<string,unknown>;
 if(!isUuid(body.organizationId)||!isUuid(body.batchId)||
    !isUuid(body.actionId)||!['prepare','decide'].includes(String(body.action)))
  return fail('INVALID_REQUEST',400);
 const fields=Object.keys(body);
 if(fields.some(k=>!['organizationId','batchId','actionId',
                   'action','decision','expectedRevision'].includes(k)))
  return fail('INVALID_REQUEST',400);
 if(body.action==='prepare'&&('decision' in body||'expectedRevision' in body))
  return fail('INVALID_REQUEST',400);
 if(body.action==='decide'&&
  (!['approve','reject','void'].includes(String(body.decision))||
   typeof body.expectedRevision!=='number'||
   !Number.isSafeInteger(body.expectedRevision)||
   (body.decision==='void'?body.expectedRevision!==2:body.expectedRevision!==1)))
  return fail('INVALID_REQUEST',400);
 let session:Awaited<ReturnType<typeof memberOwnerAdmin>>;
 try{session=await memberOwnerAdmin(body.organizationId)}catch{return fail('UNAVAILABLE',503)}
 if(!session)return fail('NOT_FOUND',404);
 const limiter=await consumeRateLimit('evolution-handoff-review:'+session.user.id,5,300)
  .catch(()=>null);
 if(!limiter)return fail('UNAVAILABLE',503);
 if(!limiter.allowed)return fail('RATE_LIMITED',429);
 const admin=createAdminSupabase();
 const {data,error}=body.action==='prepare'
  ?await admin.rpc('evolution_import_handoff_prepare',{
    p_org:body.organizationId,p_actor:session.user.id,
    p_batch:body.batchId,p_action:body.actionId,
   })
  :await admin.rpc('evolution_import_handoff_decide',{
    p_org:body.organizationId,p_actor:session.user.id,
    p_batch:body.batchId,p_action:body.actionId,
    p_decision:body.decision,p_expected_revision:body.expectedRevision,
   });
 if(error)return rpcError(error);
 const clean=receipt(data);
 return clean&&clean.batchId===body.batchId?ok(clean,body.action==='prepare'?201:200):
  fail('UNAVAILABLE',503);
}
