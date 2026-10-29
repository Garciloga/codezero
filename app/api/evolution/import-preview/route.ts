import 'server-only';
import {randomUUID} from 'node:crypto';
import {workspaceUser} from '../../../../lib/workspace-server';
import {trustedWorkspaceMutation,isUuid} from '../../../../lib/workspace-sandbox';
import {evolutionFeatureEnabled} from '../../../../lib/roadmap-foundations/evolution-feature-policy';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedJson} from '../../../../lib/bounded-json';
import {previewStaffImport,type StaffImportRow} from '../../../../lib/future-modules/bulk-import';
import {prepareStaffImportPlan} from '../../../../lib/future-modules/bulk-import-plan';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const response=(error:string,status:number)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}});
const enabled=()=>evolutionFeatureEnabled('F4');
/** Sandbox-only preview; no invitations, user creation, persistence or grants.
 * A fingerprint documents proposal integrity; it is never an approval token.
 */
export async function POST(req:Request){
  if(!enabled())return response('NOT_FOUND',404);
  if(!trustedWorkspaceMutation(req)||req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json')
    return response('FORBIDDEN',403);
  const session=await workspaceUser();
  if(!session)return response('UNAUTHORIZED',401);
  const bucket=await consumeRateLimit('evolution-import-preview:'+session.user.id,12,300)
    .catch(()=>null);
  if(!bucket)return response('UNAVAILABLE',503);
  if(!bucket.allowed)return response('RATE_LIMITED',429);
  let value:unknown;
  try{value=await boundedJson(req,64000);}catch{return response('INVALID_REQUEST',400);}
  if(!value||typeof value!=='object'||Array.isArray(value))return response('INVALID_REQUEST',400);
  const body=value as Record<string,unknown>;
  if(!isUuid(body.organizationId)||!Array.isArray(body.rows)||
     body.rows.length<1||body.rows.length>100)return response('INVALID_REQUEST',400);
  // Database-backed, current membership is essential. Platform-level role
  // cannot bypass another organization's row-level access.
  const [{data:member,error:memberError},{data:org,error:orgError}]=await Promise.all([
    session.supabase.from('organization_memberships')
      .select('user_id,organization_id,active,role')
      .eq('organization_id',body.organizationId).eq('user_id',session.user.id)
      .eq('active',true).maybeSingle(),
    session.supabase.from('organizations').select('id,active')
      .eq('id',body.organizationId).eq('active',true).maybeSingle(),
  ]);
  if(memberError||orgError)return response('UNAVAILABLE',503);
  if(!member||!org||member.user_id!==session.user.id||
     member.organization_id!==body.organizationId||
     member.active!==true||org.id!==body.organizationId||org.active!==true||
     !['owner','admin'].includes(member.role))return response('NOT_FOUND',404);
  // Shape-check independently of preview so that untrusted arrays, null and
  // nested objects cannot trigger accidental coercion or database operations.
  const rows=body.rows as unknown[];
  if(rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)||
    ['externalEmployeeId','email','teamCode','positionKey'].some(k=>
      typeof (r as Record<string,unknown>)[k]!=='string'||
      ((r as Record<string,string>)[k]).length>300)))return response('INVALID_REQUEST',400);
  const staff=rows as StaffImportRow[];
  const preview=previewStaffImport({organizationId:body.organizationId,rows:staff});
  if(!preview.ok)return response('INVALID_REQUEST',400);
  // Only row numbers and error codes are returned, not personal data.
  const errors=preview.value.errors.map(({index,column,code})=>({index,column,code}));
  if(errors.length){
    return Response.json({valid:false,rowCount:rows.length,acceptedCount:preview.value.accepted.length,
      errors,writeEnabled:false},{status:200,headers:{'Cache-Control':'no-store'}});
  }
  const now=new Date(),until=new Date(now.getTime()+3600000);
  const plan=prepareStaffImportPlan({
    batchId:randomUUID(),organizationId:body.organizationId,
    requestedByUserId:session.user.id,rows:staff,
    preparedAt:now.toISOString(),expiresAt:until.toISOString(),
  });
  if(!plan.ok)return response('INVALID_REQUEST',400);
  return Response.json({
    valid:true,rowCount:plan.value.rowCount,batchId:plan.value.batchId,
    fingerprint:plan.value.fingerprint,expiresAt:plan.value.expiresAt,
    status:'preview_only',approvalSaved:false,
    writeEnabled:false,requiresAdminApproval:true,
  },{status:200,headers:{'Cache-Control':'no-store'}});
}
