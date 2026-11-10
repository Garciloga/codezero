import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {isHarkatAudience,isHarkatCategory} from '../../../../../../lib/harkat/communications-audience';
import {getRemainingHarkatBatchPreview} from '../../../../../../lib/harkat/communications-audience-server';
import {isHarkatMailLanguage,isHarkatCountryCode} from '../../../../../../lib/harkat/communications-geography';

const back=(req:Request,id:string,result:string)=>
 NextResponse.redirect(new URL('/admin/crm/comunicaciones/'+id+'?result='+result,req.url),303);

/** Transactionally freeze a consent-checked recipient snapshot. This does NOT send.
 * The owner must separately activate an audited dispatch before any message leaves Harkat.
 */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('harkat-prepare:'+staff.user.id,8,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,1600);}catch{return new Response(null,{status:413});}
 const id=String(form.get('campaign_id')??''),action=String(form.get('action')??'');
 const rawLimit=String(form.get('recipient_limit')??'all').trim();
 // The owner may select the entire consent-verified audience; this is a
 // preparation safety bound, not an email provider's daily sending allowance.
 const fullAudience=rawLimit==='all';
 const requestedLimit=fullAudience?10000:Number(rawLimit);
 if(!fullAudience&&(!/^[0-9]{1,5}$/.test(rawLimit)||!Number.isSafeInteger(requestedLimit)||
  requestedLimit<1||requestedLimit>10000))return new Response(null,{status:400});
 if(!isUuid(id)||!['prepare','reset'].includes(action))return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const {data:draft,error}=await admin.from('harkat_communication_campaigns')
  .select('id,status,audience,category,target_locale,target_country_code,batch_series_id,created_by').eq('id',id).eq('created_by',staff.user.id).maybeSingle();
 if(error||!draft)return new Response(null,{status:404});
 if(action==='reset'){
  if(draft.status!=='prepared')return back(req,id,'invalid');
  const result=await admin.rpc('harkat_reset_communication',{p_campaign:id,p_actor:staff.user.id});
  return back(req,id,result.error||result.data!==true?'unavailable':'reset');
 }
 if(draft.status!=='draft'||!isHarkatAudience(draft.audience)||!isHarkatCategory(draft.category)||!isHarkatMailLanguage(draft.target_locale)||
  (draft.target_country_code!==null&&!isHarkatCountryCode(draft.target_country_code)))
  return back(req,id,'invalid');
 let audience;
 try{audience=await getRemainingHarkatBatchPreview(admin,draft.audience,draft.category,{
  language:draft.target_locale,country:draft.target_country_code
 },draft.batch_series_id,id);}
 catch{return back(req,id,'audience_unavailable');}
 if(audience.eligible.length===0)return back(req,id,'none_eligible');
 // The owner explicitly chooses the whole eligible audience or a finite subset.
 // Preparation revalidates every recipient in a single database transaction;
 // dispatch is separately approved and subject to the provider's actual quotas.
 const selected=audience.eligible.slice().sort((a,b)=>a.email.localeCompare(b.email)||a.account_id.localeCompare(b.account_id)).slice(0,requestedLimit);
 const recipients=selected.map(c=>({
  account_id:c.account_id,email:c.email,contact_name:c.contact_name??null,
  country_code:c.country_code,locale:c.locale
 }));
 const prepared=await admin.rpc('harkat_prepare_communication',{
  p_campaign:id,p_actor:staff.user.id,p_recipients:recipients
 });
 if(prepared.error||prepared.data!==recipients.length)return back(req,id,'eligibility_changed');
 return back(req,id,'prepared');
}
