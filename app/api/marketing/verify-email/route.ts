import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {confirmEmailVerification} from '../../../../lib/organic-email-verification-server';

export const runtime='nodejs';
export async function POST(req:Request){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403,headers});
 const ct=req.headers.get('content-type')??'';
 if(!ct.startsWith('application/x-www-form-urlencoded')&&!ct.startsWith('multipart/form-data'))return new Response(null,{status:415,headers});
 let form:FormData;
 try{form=await boundedForm(req,2048);}catch{return new Response(null,{status:413,headers});}
 if([...new Set(form.keys())].some(key=>form.getAll(key).length!==1||typeof form.get(key)!=='string'))return new Response(null,{status:400,headers});
 const id=String(form.get('intake')??''),token=String(form.get('token')??'');
 if(!/^[0-9a-f-]{36}$/i.test(id)||!/^[a-f0-9]{64}$/i.test(token))return new Response(null,{status:404,headers});
 const quota=await consumeRateLimit('organic-email-confirm:'+id,8,3600);
 if(!quota.allowed)return new Response(null,{status:429,headers});
 try{
  const status=await confirmEmailVerification(createAdminSupabase(),id,token);
  if(status==='not_found'||status==='invalid')return new Response(null,{status:404,headers});
  if(status==='conflict')return new Response(null,{status:409,headers});
  const next=NextResponse.redirect(new URL('/marketing/confirmar-correo?estado=confirmado',req.url),303);
  next.headers.set('Referrer-Policy','no-referrer');
  next.headers.set('Cache-Control','no-store');
  return next;
 }catch{return new Response(null,{status:503,headers});}
}
