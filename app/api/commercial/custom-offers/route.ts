import {getServerUser} from '../../../../lib/supabase-server';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {trustedWorkspaceMutation,isUuid} from '../../../../lib/workspace-sandbox';
import {createCustomOfferDraft,issueCustomOffer,claimCustomOffer,customOfferCustomerStatus,listCustomOffers,listCustomOfferModuleReadiness,certifyCustomOffer,reissueCustomOffer,resolveCustomOfferFinancialReview,retryCustomOfferDelivery} from '../../../../lib/commercial/custom-offer-server';
import {createCustomOfferCheckout,customOfferCheckoutReleased} from '../../../../lib/commercial/custom-offer-checkout-server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer'} as const;
const fail=(error:string,status:number)=>Response.json({error},{status,headers});
const modules=(value:unknown):value is string[]=>Array.isArray(value)&&value.length<=32&&value.every(k=>typeof k==='string'&&k.length<=63);
async function readBounded(req:Request){
 if(!req.body)return null;
 const reader=req.body.getReader();
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let size=0,body='';
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>8192){await reader.cancel();return null;}
   body+=decoder.decode(value,{stream:true});
  }
  body+=decoder.decode();
  const value:unknown=JSON.parse(body);
  return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
 }catch{return null;}finally{reader.releaseLock();}
}
/** Authenticated proposal operations; checkout remains release-gated. */
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return fail('UNTRUSTED_ORIGIN',403);
 if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')
  return fail('INVALID_CONTENT_TYPE',415);
 const {data:{user}}=await getServerUser();
 if(!user||!isUuid(user.id))return fail('UNAUTHENTICATED',401);
 const b=await readBounded(req);
 if(!b||!['draft','issue','claim','checkout','status','list','module_readiness','certify','reissue','resolve_financial','retry_delivery'].includes(String(b.action)))return fail('INVALID_REQUEST',400);
 try{
  const rate=await consumeRateLimit('custom-offer:'+user.id+':'+String(b.action),10,600);
  if(!rate.allowed)return fail('RATE_LIMITED',429);
 }catch{return fail('RATE_LIMIT_UNAVAILABLE',503);}
 try{
  if(b.action==='list')return Response.json(await listCustomOffers(),{headers});
  if(b.action==='module_readiness')return Response.json(await listCustomOfferModuleReadiness(),{headers});
  if(b.action==='retry_delivery'){
   if(!isUuid(b.offerId))return fail('INVALID_REQUEST',400);
   return Response.json(await retryCustomOfferDelivery(b.offerId),{headers});
  }
  if(b.action==='resolve_financial'){
   if(!isUuid(b.offerId)||typeof b.note!=='string')return fail('INVALID_REQUEST',400);
   return Response.json(await resolveCustomOfferFinancialReview(b.offerId,b.note),{headers});
  }
  if(b.action==='certify'){
   if(!isUuid(b.offerId))return fail('INVALID_REQUEST',400);
   return Response.json(await certifyCustomOffer(b.offerId),{headers});
  }
  if(b.action==='reissue'){
   if(!isUuid(b.offerId)||typeof b.expiresAt!=='string')return fail('INVALID_REQUEST',400);
   return Response.json(await reissueCustomOffer(b.offerId,b.expiresAt),{status:201,headers});
  }
  if(b.action==='draft'){
   if(typeof b.companyName!=='string'||typeof b.recipientEmail!=='string'||typeof b.expiresAt!=='string'||
      typeof b.monthlySeatCents!=='number'||typeof b.seats!=='number'||!modules(b.coreModules)||!modules(b.extraModules))
    return fail('INVALID_REQUEST',400);
   const result=await createCustomOfferDraft({companyName:b.companyName,recipientEmail:b.recipientEmail,
    coreModules:b.coreModules,extraModules:b.extraModules,monthlySeatCents:b.monthlySeatCents,seats:b.seats,expiresAt:b.expiresAt});
   return Response.json(result,{status:201,headers});
  }
  if(b.action==='issue'){
   if(!isUuid(b.offerId))return fail('INVALID_REQUEST',400);
   return Response.json(await issueCustomOffer(b.offerId),{headers});
  }
  if(b.action==='status'){
   if(!isUuid(b.offerId))return fail('INVALID_REQUEST',400);
   return Response.json(await customOfferCustomerStatus(b.offerId),{headers});
  }
  if(b.action==='checkout'){
   if(!customOfferCheckoutReleased())return fail('CUSTOM_OFFER_CHECKOUT_DISABLED',409);
   if(!isUuid(b.offerId)||(b.organizationId!==null&&!isUuid(b.organizationId))||
      (b.interval!=='month'&&b.interval!=='year')||b.termsAccepted!==true||b.paymentAuthorization!==true||typeof b.termsVersion!=='string')
    return fail('INVALID_REQUEST',400);
   return Response.json(await createCustomOfferCheckout({offerId:b.offerId,organizationId:b.organizationId,
    interval:b.interval,termsAccepted:true,termsVersion:b.termsVersion}),{headers});
  }
  if(typeof b.token!=='string')return fail('INVALID_REQUEST',400);
  return Response.json(await claimCustomOffer(b.token),{headers});
 }catch(e){
  const code=e instanceof Error?e.message:'CUSTOM_OFFER_UNAVAILABLE';
  if(code==='CUSTOM_OFFERS_DISABLED')return fail(code,404);
  if(code==='CUSTOM_OFFER_FORBIDDEN')return fail(code,403);
  if(['CUSTOM_OFFER_INVALID','CUSTOM_OFFER_AMOUNT_INVALID','CUSTOM_OFFER_AMOUNT_LIMIT','CUSTOM_OFFER_DRAFT_INVALID'].includes(code))
   return fail('INVALID_REQUEST',400);
  if(b.action==='certify'&&['CUSTOM_CERT_MODULE_NOT_RELEASED','CUSTOM_CERT_OVERLAPPING_RIGHTS','CUSTOM_CERT_DRAFT_REQUIRED','CUSTOM_CERT_ORDER_EXISTS','CUSTOM_CERT_DUPLICATE_MODULE'].includes(code))return fail(code,409);
  if(['CUSTOM_OFFER_NOT_ISSUABLE','CUSTOM_OFFER_UNAVAILABLE','CUSTOM_OFFER_CERTIFICATION_UNAVAILABLE','CUSTOM_OFFER_REISSUE_REVIEW_REQUIRED','CUSTOM_OFFER_FINANCIAL_REVIEW_REQUIRED'].includes(code))return fail('CUSTOM_OFFER_UNAVAILABLE',409);
  return fail('CUSTOM_OFFER_SERVICE_UNAVAILABLE',503);
 }
}
