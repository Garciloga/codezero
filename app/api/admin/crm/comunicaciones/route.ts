import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {isHarkatAudience,isHarkatCategory,validAudienceCategory} from '../../../../../lib/harkat/communications-audience';
import {isHarkatCountryCode,isHarkatMailLanguage} from '../../../../../lib/harkat/communications-geography';

const home='/admin/crm/comunicaciones';
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const limit=await consumeRateLimit('harkat-comm-draft:'+staff.user.id,20,3600);
 if(!limit.allowed)return new Response(null,{status:429});
 let form:FormData;
 try{form=await boundedForm(req,16000);}catch{return new Response(null,{status:413});}
 const str=(key:string)=>String(form.get(key)??'').trim();
 const action=str('action')||'create';
 const title=str('title'),subject=str('subject'),body=str('body');
 const targetLocale=str('target_locale'),targetCountryRaw=str('target_country_code');
 const validGeo=isHarkatMailLanguage(targetLocale)&&
  (!targetCountryRaw||isHarkatCountryCode(targetCountryRaw));
 const targetCountry=targetCountryRaw||null;
 const validContent=title.length>=3&&title.length<=160&&subject.length>=3&&subject.length<=180
  &&body.length>=10&&body.length<=12000&&!/[\r\n]/.test(subject);
 const admin=createAdminSupabase();
 if(action==='update'){
  const id=str('campaign_id');
  if(!isUuid(id))return new Response(null,{status:400});
  const redirect=(result:string)=>NextResponse.redirect(new URL(home+'/'+id+'?result='+result,req.url),303);
  if(!validContent||!validGeo)return redirect('invalid');
  const {data:draft,error:draftError}=await admin.from('harkat_communication_campaigns')
   .select('id,status').eq('id',id).eq('created_by',staff.user.id).maybeSingle();
  if(draftError||!draft||draft.status!=='draft')return new Response(null,{status:404});
  const refs=[...body.matchAll(/\[\[imagen:([a-z0-9-]{1,64})\]\]/g)].map(x=>x[1]);
  if(refs.length){
   const attachments=await admin.from('harkat_communication_attachments')
    .select('content_id').eq('campaign_id',id).eq('is_inline',true).limit(11);
   if(attachments.error||refs.some(ref=>!attachments.data?.some(a=>a.content_id===ref)))
    return redirect('invalid');
  }
  const {data,error}=await admin.from('harkat_communication_campaigns')
   .update({title,subject,body,target_locale:targetLocale,target_country_code:targetCountry,updated_at:new Date().toISOString()})
   .eq('id',id).eq('created_by',staff.user.id).eq('status','draft').select('id').maybeSingle();
  return redirect(error||!data?'unavailable':'updated');
 }
 if(action!=='create')return new Response(null,{status:400});
 const audience=str('audience'),category=str('category');
 if(!isHarkatAudience(audience)||!isHarkatCategory(category)||!validAudienceCategory(audience,category)||!validContent||!validGeo)
  return NextResponse.redirect(new URL(home+'?result=invalid',req.url),303);
 const {data,error}=await admin.from('harkat_communication_campaigns').insert({
  created_by:staff.user.id,audience,category,title,subject,body,
  target_locale:targetLocale,target_country_code:targetCountry,status:'draft'
 }).select('id').maybeSingle();
 if(error||!data)return NextResponse.redirect(new URL(home+'?result=unavailable',req.url),303);
 return NextResponse.redirect(new URL(home+'/'+data.id+'?result=created',req.url),303);
}
