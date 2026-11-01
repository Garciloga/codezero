import {NextResponse} from 'next/server';
import {createServerSupabase} from '../../../../../lib/supabase-server';
import {requireOwner} from '../../../../../lib/admin';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const QA_BRANCH='feat/nara-qa-master-modular-certification-20261031';
function next(request:Request,run:'requested'|'unavailable'){
 const url=new URL('/internal/nara-qa',request.url);url.searchParams.set('run',run);
 return NextResponse.redirect(url,{status:303,headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(request:Request){
 if(process.env.VERCEL_ENV!=='preview'||process.env.CODEZERO_ENVIRONMENT!=='sandbox')
  return new Response(null,{status:404});
 // Reject cross-origin browser requests; do not trust forwarded-host headers.
 const origin=request.headers.get('origin');
 if(!origin||origin!==new URL(request.url).origin)
  return new Response('Forbidden',{status:403});
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return new Response('Unauthorized',{status:401});
 try{await requireOwner(user.id);}catch{return new Response(null,{status:404});}
 if(process.env.GARCILOGA_QA_ONE_CLICK_ENABLED!=='1')return next(request,'unavailable');
 const token=process.env.GARCILOGA_QA_DISPATCH_TOKEN;
 if(!token)return next(request,'unavailable');
 try{
  const response=await fetch('https://api.github.com/repos/Garciloga/codezero/actions/workflows/nara-qa-master-browser.yml/dispatches',{
   method:'POST',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},
   body:JSON.stringify({ref:QA_BRANCH}),cache:'no-store',signal:AbortSignal.timeout(10000)
  });
  return next(request,response.status===204?'requested':'unavailable');
 }catch{return next(request,'unavailable');}
}
