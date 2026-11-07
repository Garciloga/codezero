import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {consumeRateLimit} from '../../../../../lib/rate-limit';

export const runtime='nodejs';
export const dynamic='force-dynamic';

/** Owner-driven import adapter for Apollo / Nara. No provider calls or outreach.
 * A future automatic connector must use this same identity resolver server-side. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('crm-unified-import:'+staff.user.id,120,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 let input:Record<string,unknown>;
 try{
  const raw=await req.text();
  if(Buffer.byteLength(raw,'utf8')>8000)return new Response(null,{status:413});
  input=JSON.parse(raw) as Record<string,unknown>;
  if(!input||Array.isArray(input)||typeof input!=='object')return new Response(null,{status:400});
 }catch{return new Response(null,{status:400});}
 const text=(key:string)=>typeof input[key]==='string'?(input[key] as string).trim():'';
 const provider=text('provider');
 const externalRef=text('external_ref');
 const company=text('company');
 const contactName=text('contact_name');
 const email=text('email').toLowerCase();
 const phone=text('phone');
 if(!['apollo','nara'].includes(provider)||!externalRef||externalRef.length>200||
   !/^[\w.:-]+$/.test(externalRef)||company.length<2||company.length>160||
   contactName.length>120||email.length>200||phone.length>20||
   (email&&!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email))||
   (phone&&!/^\+?[\d\s()-]{7,20}$/.test(phone)))return new Response(null,{status:400});
 const admin=createAdminSupabase();
 const {data,error}=await admin.rpc('crm_register_prospect',{
  p_actor:staff.user.id,p_name:company,p_source:'outbound',
  p_contact_name:contactName||null,p_contact_email:email||null,p_contact_phone:phone||null,
  p_seats:null,p_cents:null,p_next_step:null,p_next_at:null,
  p_identity_source:provider,p_external_ref:externalRef
 });
 if(error){
  const conflict=error.message?.includes('CRM_IDENTITY_CONFLICT_REVIEW_REQUIRED');
  return NextResponse.json({error:conflict?'IDENTITY_REVIEW_REQUIRED':'IMPORT_UNAVAILABLE'},
   {status:conflict?409:503,headers:{'Cache-Control':'private, no-store'}});
 }
 return NextResponse.json({account_id:data.account_id,created:data.created,
  archived:data.archived,matched_by:data.matched_by,
  action:data.archived?'KEPT_ARCHIVED':data.created?'CREATED':'REUSED'},
  {status:data.created?201:200,headers:{'Cache-Control':'private, no-store'}});
}
