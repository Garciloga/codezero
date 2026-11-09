import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isHarkatAudience,isHarkatCategory,validAudienceCategory} from '../../../../../lib/harkat/communications-audience';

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
 const audience=str('audience'),category=str('category');
 const title=str('title'),subject=str('subject'),body=str('body');
 if(!isHarkatAudience(audience)||!isHarkatCategory(category)||!validAudienceCategory(audience,category)
  ||title.length<3||title.length>160||subject.length<3||subject.length>180
  ||body.length<10||body.length>12000)
  return NextResponse.redirect(new URL(home+'?result=invalid',req.url),303);

 // The only supported mutation is a DRAFT. No provider calls, sends,
 // scheduling, recipient inserts, or mass updates to CRM stages.
 const admin=createAdminSupabase();
 const {error}=await admin.from('harkat_communication_campaigns').insert({
  created_by:staff.user.id,audience,category,title,subject,body,status:'draft'
 });
 return NextResponse.redirect(new URL(home+'?result='+(error?'unavailable':'saved')+'&audience='+audience+'&category='+category,req.url),303);
}
