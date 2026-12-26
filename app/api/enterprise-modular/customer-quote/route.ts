import {boundedForm} from '../../../../lib/bounded-form';
import {getServerUser} from '../../../../lib/supabase-server';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {parseEnterpriseQuoteSelection} from '../../../../lib/enterprise-quote-form.ts';
import {
 enterpriseQuoteCustomerActionsEnabled,requireCustomerQuoteManager,
 listCustomerQuotes,readCustomerQuote
} from '../../../../lib/enterprise-quote-customer-server';
import {
 createEnterpriseQuoteDraft,changeEnterpriseQuote
} from '../../../../lib/enterprise-quote-persistence-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const noStore={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(code:string,status:number)=>Response.json({error:code},{status,headers:noStore});

async function rateLimit(userId:string,organizationId:string,limit:number){
 try{
  const check=await consumeRateLimit('enterprise-customer-quote:'+userId+':'+organizationId,limit,600);
  return check.allowed?'ok':'limited';
 }catch{return 'unavailable';}
}
function errorResponse(e:unknown){
 const message=e instanceof Error?e.message:'';
 if(['CUSTOMER_QUOTE_FORBIDDEN','COMPANY_MANAGER_REQUIRED','INTERNAL_ORG_NO_CHARGE','UNAUTHENTICATED'].includes(message))
  return fail('FORBIDDEN',403);
 if(['INVALID_ORGANIZATION','INVALID_QUOTE_ID','INVALID_QUOTE_IDENTIFIERS','INVALID_EXPECTED_REVISION',
     'INVALID_BASE','INVALID_BUNDLE','INVALID_SEATS','INVALID_MODULES','BUNDLE_REQUIRES_ENTERPRISE',
     'MODULES_REQUIRE_ENTERPRISE','UNKNOWN_MODULE','UNKNOWN_BASE','UNKNOWN_BUNDLE',
     'MIN_FIVE_SEATS','AMOUNT_OVERFLOW'].includes(message))
  return fail('INVALID_REQUEST',400);
 if(['QUOTE_REVISION_CONFLICT','QUOTE_EXPIRED','QUOTE_NOT_EDITABLE','CUSTOMER_CONSENT_REQUIRED','QUOTE_NOT_FOUND_OR_STALE','NON_MONOTONIC_TIMESTAMP'].includes(message))
  return fail('QUOTE_CHANGED_OR_UNAVAILABLE',409);
 return fail('CUSTOMER_QUOTE_SERVICE_UNAVAILABLE',503);
}

/** Manager-only, no-store, tenant-scoped quote history. */
export async function GET(req:Request){
 if(!enterpriseQuoteCustomerActionsEnabled())return fail('QUOTE_REQUESTS_NOT_AVAILABLE',404);
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id))return fail('UNAUTHENTICATED',401);
 const url=new URL(req.url);
 const organizationId=url.searchParams.get('organization_id');
 const quoteId=url.searchParams.get('quote_id');
 if(!organizationId||!isUuid(organizationId)||quoteId!==null&&!isUuid(quoteId))
  return fail('INVALID_ID',400);
 try{
  await requireCustomerQuoteManager(organizationId);
  const rate=await rateLimit(user.id,organizationId,30);
  if(rate!=='ok')return fail(rate==='limited'?'RATE_LIMITED':'RATE_LIMIT_UNAVAILABLE',rate==='limited'?429:503);
  if(quoteId!==null){
   const item=await readCustomerQuote(organizationId,quoteId);
   return item?Response.json({item,canPurchase:false},{headers:noStore}):fail('QUOTE_NOT_FOUND',404);
  }
  const list=await listCustomerQuotes(organizationId);
  return Response.json({...list,canPurchase:false},{headers:noStore});
 }catch(e){return errorResponse(e);}
}

/**
 * Sandbox-only quote creation, revision and submission. All authorization and
 * optimistic locks are rechecked on the server and in one DB transaction.
 * A submitted quote is NOT a purchase or customer payment authorization.
 */
export async function POST(req:Request){
 if(!enterpriseQuoteCustomerActionsEnabled())return fail('QUOTE_REQUESTS_NOT_AVAILABLE',404);
 if(!trustedWorkspaceMutation(req))return fail('UNTRUSTED_ORIGIN',403);
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id))return fail('UNAUTHENTICATED',401);
 let form:FormData;
 try{form=await boundedForm(req,8192);}catch{return fail('INVALID_REQUEST',400);}
 const organizationId=form.get('organization_id');
 const quoteId=form.get('quote_id');
 const requestKey=form.get('request_key');
 const action=form.get('action');
 const rawRevision=form.get('expected_revision');
 if(typeof organizationId!=='string'||!isUuid(organizationId)||
    typeof quoteId!=='string'||!isUuid(quoteId)||
    typeof requestKey!=='string'||!isUuid(requestKey)||
    !['create','revise','submit'].includes(String(action))||
    ['organization_id','quote_id','request_key','action','expected_revision'].some(k=>form.getAll(k).length>1))
  return fail('INVALID_REQUEST',400);
 const expectedRevision=typeof rawRevision==='string'&&/^[1-9][0-9]{0,8}$/.test(rawRevision)?
   Number(rawRevision):null;
 if(action!=='create'&&expectedRevision===null)return fail('INVALID_REVISION',400);
 if(action==='create'&&rawRevision!==null)return fail('INVALID_REVISION',400);
 if(action==='submit'&&form.get('consent')!=='CONFIRM_NONBINDING_QUOTE_REVIEW')
  return fail('CUSTOMER_CONSENT_REQUIRED',400);
 if(action!=='submit'&&form.has('consent'))return fail('UNEXPECTED_CONSENT',400);
 try{
  await requireCustomerQuoteManager(organizationId);
  const rate=await rateLimit(user.id,organizationId,12);
  if(rate!=='ok')return fail(rate==='limited'?'RATE_LIMITED':'RATE_LIMIT_UNAVAILABLE',rate==='limited'?429:503);
  const result=action==='submit'?
    await changeEnterpriseQuote({
     organizationId,quoteId,requestKey,expectedRevision:expectedRevision!,
     action:{kind:'submit',customerConsent:true}
    }):action==='revise'?
    await changeEnterpriseQuote({
     organizationId,quoteId,requestKey,expectedRevision:expectedRevision!,
     action:{kind:'revise',request:parseEnterpriseQuoteSelection(form)}
    }):
    await createEnterpriseQuoteDraft({
     organizationId,quoteId,requestKey,request:parseEnterpriseQuoteSelection(form)
    });
  return Response.json({
   status:result.state,quoteId:result.quoteId,revision:result.revision,
   annualPrepayCents:result.quote.annualPrepayCents,currency:'MXN',
   persisted:true,canPurchase:false,createsCharge:false,grantsEntitlements:false
  },{headers:noStore});
 }catch(e){return errorResponse(e);}
}
