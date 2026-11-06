import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {demoResponseEnabled} from '../../../../lib/organic-demo-response';
import {recordDemoResponse} from '../../../../lib/organic-demo-response-server';

export const runtime='nodejs';
export async function POST(req:Request){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403,headers});
 if(!demoResponseEnabled(process.env))return new Response(null,{status:404,headers});
 const ct=req.headers.get('content-type')??'';
 if(!ct.startsWith('application/x-www-form-urlencoded')&&!ct.startsWith('multipart/form-data'))
  return new Response(null,{status:415,headers});
 let form:FormData;
 try{form=await boundedForm(req,2048);}catch{return new Response(null,{status:413,headers});}
 const keys=new Set(['intake','token','choice']);
 if([...form.keys()].some(k=>!keys.has(k)||form.getAll(k).length!==1||typeof form.get(k)!=='string'))
  return new Response(null,{status:400,headers});
 const id=String(form.get('intake')??''),token=String(form.get('token')??'');
 const choice=String(form.get('choice')??'');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||
  !/^[a-f0-9]{64}$/i.test(token)||!['accept','decline'].includes(choice))
  return new Response(null,{status:404,headers});
 try{
  const quota=await consumeRateLimit('demo-proposal-response:'+id,12,3600);
  if(!quota.allowed)return new Response(null,{status:429,headers});
  const status=await recordDemoResponse(createAdminSupabase(),id,token,choice as 'accept'|'decline');
  if(status==='disabled'||status==='invalid')return new Response(null,{status:404,headers});
  if(status==='conflict')return new Response(null,{status:409,headers});
  const redirect=NextResponse.redirect(new URL('/marketing/responder-demostracion?estado=registrado',req.url),303);
  redirect.headers.set('Cache-Control','no-store');
  redirect.headers.set('Referrer-Policy','no-referrer');
  return redirect;
 }catch{
  return new Response(null,{status:503,headers});
 }
}
