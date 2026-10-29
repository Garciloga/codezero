import 'server-only';
import {workspaceUser} from '../../../../lib/workspace-server';
import {trustedWorkspaceMutation,isUuid} from '../../../../lib/workspace-sandbox';
import {evolutionFeatureEnabled} from '../../../../lib/roadmap-foundations/evolution-feature-policy';
import {boundedJson} from '../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {previewStaffImport,type StaffImportRow} from '../../../../lib/future-modules/bulk-import';
import {previewFingerprint} from '../../../../lib/future-modules/bulk-import-plan';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(value:Record<string,unknown>,status=200)=>Response.json(value,{
  status,headers:{'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'},
});
const fail=(reason:string,status:number)=>reply({error:reason},status);
// Separate opt-in: preview access never implicitly enables durable approval.
const durableEnabled=()=>evolutionFeatureEnabled('F4')&&
  process.env.GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL==='1';

/** This endpoint remains OFF unless both the verified sandbox and F4 flag are
 * enabled. It CANNOT import employees: the SQL stores only a fingerprint,
 * row count, revision and audit events. No raw CSV/PII is persisted.
 *
 * The RPC definitions must be separately installed/tested against a disposable
 * PostgreSQL before anyone considers sandbox activation. Missing RPC => 503.
 */
async function adminSession(org:string){
  const session=await workspaceUser();
  if(!session)return null;
  const [{data:m,error:me},{data:o,error:oe}]=await Promise.all([
    session.supabase.from('organization_memberships')
      .select('user_id,organization_id,active,role')
      .eq('organization_id',org).eq('user_id',session.user.id)
      .eq('active',true).maybeSingle(),
    session.supabase.from('organizations').select('id,active')
      .eq('id',org).eq('active',true).maybeSingle(),
  ]);
  if(me||oe)throw Error('IMPORT_AUTH_UNAVAILABLE');
  if(!m||!o||m.user_id!==session.user.id||m.organization_id!==org||
     m.active!==true||o.id!==org||o.active!==true||
     !['owner','admin'].includes(m.role))return null;
  return session;
}
function safeRpcError(error:{code?:string}|null|undefined){
  switch(error?.code){
    case '42501':return fail('NOT_FOUND',404);
    case '23505':case '40001':return fail('CONFLICT',409);
    case '22023':return fail('INVALID_OR_STALE',422);
    default:return fail('UNAVAILABLE',503);
  }
}
function safeReceipt(value:unknown){
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const r=value as Record<string,unknown>;
  if(!['prepared','approved','rejected','voided','staged','rolled_back'].includes(String(r.status))||
     !isUuid(r.batchId)||typeof r.fingerprint!=='string'||
     !/^[a-f0-9]{64}$/.test(r.fingerprint)||
     typeof r.revision!=='number'||!Number.isSafeInteger(r.revision)||
     r.revision<1||r.revision>4)return null;
  // The database owns expiry. Never echo a caller supplied timestamp or
  // imply that an idempotent retry extended the prepared batch lifetime.
  const expiresAt=typeof r.expiresAt==='string'&&r.expiresAt.length<=50&&
    Number.isFinite(Date.parse(r.expiresAt))?r.expiresAt:null;
  const rowCount=typeof r.rowCount==='number'&&Number.isSafeInteger(r.rowCount)&&
    r.rowCount>=1&&r.rowCount<=100?r.rowCount:null;
  return {batchId:r.batchId,fingerprint:r.fingerprint,
    status:r.status,revision:r.revision,writeEnabled:false as const,
    expiresAt,rowCount};
}
export async function GET(req:Request){
  if(!durableEnabled())return fail('NOT_FOUND',404);
  let org:string|null,batch:string|null;
  try{
    const url=new URL(req.url);
    org=url.searchParams.get('organization_id');
    batch=url.searchParams.get('batch_id');
  }catch{return fail('INVALID_REQUEST',400);}
  if(!isUuid(org)||!isUuid(batch))return fail('INVALID_REQUEST',400);
  let session:Awaited<ReturnType<typeof adminSession>>;
  try{session=await adminSession(org);}catch{return fail('UNAVAILABLE',503);}
  if(!session)return fail('NOT_FOUND',404);
  const {data,error}=await session.supabase.rpc('evolution_import_batch_read',{
    p_org:org,p_batch:batch,
  });
  if(error)return safeRpcError(error);
  const safe=safeReceipt(data);
  return safe?reply(safe):fail('NOT_FOUND',404);
}

export async function POST(req:Request){
  if(!durableEnabled())return fail('NOT_FOUND',404);
  if(!trustedWorkspaceMutation(req)||req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json')
    return fail('FORBIDDEN',403);
  let json:unknown;
  try{json=await boundedJson(req,64000);}catch{return fail('INVALID_REQUEST',400);}
  if(!json||typeof json!=='object'||Array.isArray(json))return fail('INVALID_REQUEST',400);
  const body=json as Record<string,unknown>;
  if(!isUuid(body.organizationId)||!['prepare','decide'].includes(String(body.action)))
    return fail('INVALID_REQUEST',400);
  let session:Awaited<ReturnType<typeof adminSession>>;
  try{session=await adminSession(body.organizationId);}catch{return fail('UNAVAILABLE',503);}
  if(!session)return fail('NOT_FOUND',404);
  const rate=await consumeRateLimit('evolution-import-plan:'+session.user.id,8,300).catch(()=>null);
  if(!rate)return fail('UNAVAILABLE',503);
  if(!rate.allowed)return fail('RATE_LIMITED',429);

  if(body.action==='prepare'){
    // Fresh server-side validation is mandatory. Client-supplied digests,
    // admin roles, plan status and timestamps are NOT accepted.
    if(!Array.isArray(body.rows)||body.rows.length<1||body.rows.length>100)
      return fail('INVALID_REQUEST',400);
    const raw=body.rows as unknown[];
    if(raw.some(r=>!r||typeof r!=='object'||Array.isArray(r)||
      ['externalEmployeeId','email','teamCode','positionKey'].some(k=>
        typeof (r as Record<string,unknown>)[k]!=='string'||
        (r as Record<string,string>)[k].length>300)))
      return fail('INVALID_REQUEST',400);
    const preview=previewStaffImport({organizationId:body.organizationId,rows:raw as StaffImportRow[]});
    if(!preview.ok||preview.value.errors.length||preview.value.accepted.length!==raw.length)
      return fail('INVALID_ROWS',422);
    // The caller generates a stable UUID once for this logical intent and must
    // reuse it on retries (e.g. crypto.randomUUID in a private admin UI).
    // No server-generated replacement: otherwise a lost response can create
    // a second batch on retry.
    if(!isUuid(body.batchId)||Object.prototype.hasOwnProperty.call(body,'expiresAt'))
      return fail('INVALID_REQUEST',400);
    const batch=body.batchId;
    const fingerprint=previewFingerprint(preview.value);
    // Each RPC argument uses a newly bounded server timestamp, but the SQL
    // preserves and returns the ORIGINAL expiry when batchId already exists.
    const expiry=new Date(Date.now()+3600000).toISOString();
    const {data,error}=await session.supabase.rpc('evolution_import_batch_prepare',{
      p_org:body.organizationId,p_batch:batch,
      p_fingerprint:fingerprint,p_rows:raw.length,p_expires_at:expiry,
    });
    if(error)return safeRpcError(error);
    const safe=safeReceipt(data);
    return safe?.expiresAt?reply({...safe,approvalSaved:false},201):fail('UNAVAILABLE',503);
  }

  // An approval is a durable INTENT, not an authorization to import accounts.
  // It does not send email, invite, upsert memberships or grant rights.
  if(!isUuid(body.batchId)||!isUuid(body.actionId)||
     !['approve','reject','void'].includes(String(body.kind))||
     typeof body.expectedRevision!=='number'||!Number.isSafeInteger(body.expectedRevision)||
     ![1,2].includes(body.expectedRevision)||
     typeof body.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(body.fingerprint))
    return fail('INVALID_REQUEST',400);
  const {data,error}=await session.supabase.rpc('evolution_import_batch_decide',{
    p_org:body.organizationId,p_batch:body.batchId,p_action:body.actionId,
    p_kind:body.kind,p_expected:body.expectedRevision,p_fingerprint:body.fingerprint,
  });
  if(error)return safeRpcError(error);
  const safe=safeReceipt(data);
  return safe?reply(safe):fail('UNAVAILABLE',503);
}
