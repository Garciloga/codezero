import 'server-only';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {trustedWorkspaceMutation,isUuid} from '../../../../lib/workspace-sandbox';
import {evolutionFeatureEnabled} from '../../../../lib/roadmap-foundations/evolution-feature-policy';
import {boundedJson} from '../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {previewStaffImport,type StaffImportRow} from '../../../../lib/future-modules/bulk-import';
import {previewFingerprint,previewFingerprintPayload} from '../../../../lib/future-modules/bulk-import-plan';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(obj:Record<string,unknown>,status=200)=>Response.json(obj,{
  status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'},
});
const fail=(reason:string,status:number)=>json({error:reason},status);

/** Separate third lock: durable APPROVAL is not permission to STAGE anything.
 * This never sends invitations or creates Auth users, even when enabled.
 * SQL staging bridge uses server-only service_role RPC after this route's
 * live session check; it has NO grant to authenticated clients directly.
 * It is NOT installed: until a reviewed QA migration and
 * explicit operator opt-in this route returns 404 for all callers.
 */
const stageEnabled=()=>evolutionFeatureEnabled('F4')&&
  process.env.GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL==='1'&&
  process.env.GARCILOGA_EVOLUTION_IMPORT_STAGE_WRITES==='1';

async function activeAdmin(organizationId:string){
  const session=await workspaceUser();
  if(!session)return null;
  const [{data:m,error:me},{data:o,error:oe}]=await Promise.all([
    session.supabase.from('organization_memberships')
      .select('organization_id,user_id,active,role')
      .eq('organization_id',organizationId)
      .eq('user_id',session.user.id).eq('active',true).maybeSingle(),
    session.supabase.from('organizations')
      .select('id,active').eq('id',organizationId)
      .eq('active',true).maybeSingle(),
  ]);
  if(me||oe)throw Error('IMPORT_AUTH_UNAVAILABLE');
  if(!m||!o||m.user_id!==session.user.id||
    m.organization_id!==organizationId||m.active!==true||
    o.id!==organizationId||o.active!==true||
    !['owner','admin'].includes(m.role))return null;
  return session;
}
function safeError(error:{code?:string}|null|undefined){
  if(error?.code==='42501')return fail('NOT_FOUND',404);
  if(error?.code==='23505'||error?.code==='40001'||error?.code==='23514')
    return fail('CONFLICT',409);
  if(error?.code==='22023'||error?.code==='22P02')
    return fail('INVALID_OR_STALE',422);
  return fail('UNAVAILABLE',503);
}
function receipt(value:unknown){
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  if(!isUuid(v.batchId)||!['staged','rolled_back'].includes(String(v.status))||
      !Number.isInteger(v.revision)||
      (v.status==='staged'&&v.revision!==3)||
      (v.status==='rolled_back'&&v.revision!==4)||
      v.invited!==0)return null;
  if(v.status==='staged'&&!isUuid(v.canonicalBatchId))return null;
  return {batchId:v.batchId,status:v.status,revision:v.revision,
    canonicalBatchId:v.status==='staged'?v.canonicalBatchId:null,
    invited:0,writeEnabled:false};
}
export async function POST(req:Request){
  if(!stageEnabled())return fail('NOT_FOUND',404);
  if(!trustedWorkspaceMutation(req)||
    req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json')
    return fail('FORBIDDEN',403);
  let payload:unknown;
  try{payload=await boundedJson(req,64000)}catch{return fail('INVALID_REQUEST',400)}
  if(!payload||typeof payload!=='object'||Array.isArray(payload))
    return fail('INVALID_REQUEST',400);
  const body=payload as Record<string,unknown>;
  if(!isUuid(body.organizationId)||!isUuid(body.batchId)||
     !isUuid(body.actionId)||!['stage','rollback'].includes(String(body.action)))
    return fail('INVALID_REQUEST',400);
  let session:Awaited<ReturnType<typeof activeAdmin>>;
  try{session=await activeAdmin(body.organizationId)}catch{return fail('UNAVAILABLE',503)}
  if(!session)return fail('NOT_FOUND',404);
  const limiter=await consumeRateLimit('evolution-import-stage:'+session.user.id,4,300)
     .catch(()=>null);
  if(!limiter)return fail('UNAVAILABLE',503);
  if(!limiter.allowed)return fail('RATE_LIMITED',429);

  if(body.action==='rollback'){
    if(Object.prototype.hasOwnProperty.call(body,'rows'))
      return fail('INVALID_REQUEST',400);
    const {data,error}=await createAdminSupabase().rpc('evolution_import_rollback_stage',{
      p_org:body.organizationId,p_actor:session.user.id,p_batch:body.batchId,p_action:body.actionId,
    });
    if(error)return safeError(error);
    const safe=receipt(data);
    return safe?json(safe):fail('UNAVAILABLE',503);
  }

  if(!Array.isArray(body.rows)||body.rows.length<1||body.rows.length>100)
    return fail('INVALID_REQUEST',400);
  const rows:unknown[]=body.rows;
  if(rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)||
    ['externalEmployeeId','email','teamCode','positionKey'].some(k=>
      typeof (r as Record<string,unknown>)[k]!=='string'||
      (r as Record<string,string>)[k].length>300)))
    return fail('INVALID_REQUEST',400);
  const preview=previewStaffImport({
    organizationId:body.organizationId,rows:rows as StaffImportRow[],
  });
  if(!preview.ok||preview.value.errors.length||
     preview.value.accepted.length!==rows.length)return fail('INVALID_ROWS',422);
  const fingerprint=previewFingerprint(preview.value);
  // Never authorize from a client approval flag. Read the persisted DB
  // receipt under this session. SQL independently rechecks the SHA256,
  // status, revision, actor, team and seat capacity in one transaction.
  const prior=await session.supabase.rpc('evolution_import_batch_read',{
    p_org:body.organizationId,p_batch:body.batchId,
  });
  if(prior.error)return safeError(prior.error);
  const approved=prior.data as Record<string,unknown>|null;
  if(!approved||approved.status!=='approved'||approved.revision!==2||
     approved.fingerprint!==fingerprint||approved.rowCount!==rows.length)
    return fail('NOT_APPROVED_OR_STALE',409);
  if(typeof approved.expiresAt!=='string'||
     !Number.isFinite(Date.parse(approved.expiresAt))||
     Date.parse(approved.expiresAt)<=Date.now())
    return fail('EXPIRED',409);
  const canonicalPayload=previewFingerprintPayload(preview.value);
  if(new TextEncoder().encode(canonicalPayload).length>64000)
    return fail('TOO_LARGE',413);
  const {data,error}=await createAdminSupabase().rpc('evolution_import_stage',{
    p_org:body.organizationId,p_actor:session.user.id,p_batch:body.batchId,
    p_action:body.actionId,p_payload:canonicalPayload,
  });
  if(error)return safeError(error);
  const safe=receipt(data);
  return safe?json({...safe,emailsSent:0},201):fail('UNAVAILABLE',503);
}


/** Private aggregate-only view of canonical team/position mappings.
 * Each group is suppressed when fewer than five employees share it. No
 * employee IDs, emails, job titles or individual learning paths are returned.
 * Uses a service-role RPC only AFTER validating the live admin session.
 */
export async function GET(req:Request){
 if(!stageEnabled())return fail('NOT_FOUND',404);
 let org:string|null,batch:string|null;
 try{
  const url=new URL(req.url);
  org=url.searchParams.get('organization_id');
  batch=url.searchParams.get('batch_id');
 }catch{return fail('INVALID_REQUEST',400)}
 if(!isUuid(org)||!isUuid(batch))return fail('INVALID_REQUEST',400);
 let session:Awaited<ReturnType<typeof activeAdmin>>;
 try{session=await activeAdmin(org)}catch{return fail('UNAVAILABLE',503)}
 if(!session)return fail('NOT_FOUND',404);
 const limiter=await consumeRateLimit('evolution-import-stage-summary:'+session.user.id,12,300)
  .catch(()=>null);
 if(!limiter)return fail('UNAVAILABLE',503);
 if(!limiter.allowed)return fail('RATE_LIMITED',429);
 const {data,error}=await createAdminSupabase().rpc('evolution_import_stage_summary',{
  p_org:org,p_actor:session.user.id,p_batch:batch,
 });
 if(error)return safeError(error);
 if(!data||typeof data!=='object'||Array.isArray(data))
  return fail('UNAVAILABLE',503);
 const result=data as Record<string,unknown>;
 if(result.batchId!==batch||!['staged','rolled_back'].includes(String(result.status))||
  typeof result.mappedRows!=='number'||!Number.isSafeInteger(result.mappedRows)||
  result.mappedRows<0||result.mappedRows>100||result.groupThreshold!==5||
  !Array.isArray(result.groups)||result.groups.length>100)
  return fail('UNAVAILABLE',503);
 const groups:{team:string;positionKey:string;count:number}[]=[];
 for(const item of result.groups){
  if(!item||typeof item!=='object'||Array.isArray(item))
   return fail('UNAVAILABLE',503);
  const group=item as Record<string,unknown>;
  if(typeof group.team!=='string'||group.team.length>120||
   /[\u0000-\u001f\u007f]/.test(group.team)||
   typeof group.positionKey!=='string'||
   !/^[a-z0-9_]{1,80}$/.test(group.positionKey)||
   typeof group.count!=='number'||!Number.isSafeInteger(group.count)||
   group.count<5||group.count>100)
    return fail('UNAVAILABLE',503);
  groups.push({team:group.team,positionKey:group.positionKey,count:group.count});
 }
 return json({
  batchId:batch,status:result.status,mappedRows:result.mappedRows,
  groupThreshold:5,groups,
 });
}
