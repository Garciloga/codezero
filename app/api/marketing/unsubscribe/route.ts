import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {validOptoutToken} from '../../../../lib/organic-followup';
import {disableOrganicFollowups} from '../../../../lib/organic-followup-server';

export const runtime='nodejs';

/** No GET mutations. A person must click the confirmation button.
 * The email stays in the private CRM; only the signed intake ID travels in the URL. */
export async function POST(req:Request){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403,headers});
 const ct=req.headers.get('content-type')??'';
 if(!ct.startsWith('application/x-www-form-urlencoded')&&!ct.startsWith('multipart/form-data'))
  return new Response(null,{status:415,headers});
 let form:FormData;
 try{form=await boundedForm(req,2048);}catch{return new Response(null,{status:413,headers});}
 if([...new Set(form.keys())].some(key=>form.getAll(key).length!==1||typeof form.get(key)!=='string'))
  return new Response(null,{status:400,headers});
 const id=String(form.get('intake')??''),token=String(form.get('token')??''),
  secret=process.env.GARCILOGA_LEAD_FOLLOWUP_SECRET;
 if(!secret||!validOptoutToken(id,token,secret))return new Response(null,{status:404,headers});
 const quota=await consumeRateLimit('organic-optout:'+id,8,3600);
 if(!quota.allowed)return new Response(null,{status:429,headers});
 try{
  const outcome=await disableOrganicFollowups(createAdminSupabase(),id);
  if(outcome.state==='not_found')return new Response(null,{status:404,headers});
  const url=new URL('/marketing/preferencias?estado=actualizado',req.url);
  const response=NextResponse.redirect(url,303);
  response.headers.set('Cache-Control','no-store');
  response.headers.set('Referrer-Policy','no-referrer');
  return response;
 }catch{return new Response(null,{status:503,headers});}
}
