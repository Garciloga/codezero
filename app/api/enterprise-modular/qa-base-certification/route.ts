import {getServerUser} from '../../../../lib/supabase-server';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {enterpriseQaBaseCertificationEnabled,certifyEnterpriseQaBase}
 from '../../../../lib/enterprise-qa-base-certification-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(status:number,error:string)=>Response.json({error},{status,headers});

/** Explicit owner-controlled QA base mapping certification; no billing or entitlements. */
export async function POST(req:Request){
 if(!enterpriseQaBaseCertificationEnabled())return fail(404,'QA_BASE_CERT_DISABLED');
 if(!trustedWorkspaceMutation(req))return fail(403,'UNTRUSTED_ORIGIN');
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id)||!user.email_confirmed_at)
  return fail(401,'VERIFIED_OWNER_SESSION_REQUIRED');
 let form:FormData;
 try{form=await boundedForm(req,2048);}catch{return fail(400,'INVALID_FORM');}
 const quoteId=form.get('quote_id');
 if(typeof quoteId!=='string'||!isUuid(quoteId)||
    form.get('confirmation')!=='I_CERTIFY_QA_ENTERPRISE_BASE_ONLY'||
    ['quote_id','confirmation'].some(x=>form.getAll(x).length!==1))
  return fail(400,'INVALID_CERTIFICATION_REQUEST');
 try{
  const check=await consumeRateLimit('enterprise-qa-certification:'+user.id,3,600);
  if(!check.allowed)return fail(429,'RATE_LIMITED');
 }catch{return fail(503,'RATE_LIMIT_UNAVAILABLE');}
 try{
  const result=await certifyEnterpriseQaBase({quoteId,ownerId:user.id});
  return Response.json(result,{headers});
 }catch(e){
  const code=e instanceof Error?e.message:'';
  if(['REVIEW_FORBIDDEN','QA_BASE_CERT_OWNER_FORBIDDEN','FORBIDDEN'].includes(code))
   return fail(403,'FORBIDDEN');
  if(['QA_BASE_CERT_REQUIRES_ENTERPRISE_BASE_ONLY','QA_BASE_CERT_CATALOG_MISMATCH',
     'QA_BASE_CERT_CONFLICT'].includes(code))
   return fail(409,'CERTIFICATION_NOT_READY');
  return fail(503,'CERTIFICATION_UNAVAILABLE');
 }
}
