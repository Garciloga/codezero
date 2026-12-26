import {createHmac} from 'node:crypto';
import {boundedForm} from '../../../../lib/bounded-form';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {observeOperation} from '../../../../lib/operation-observability';
async function run(req:Request){
 const headers={'Cache-Control':'private, no-store'};
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403,headers});
 let body;try{const form=await boundedForm(req,4000);body={email:form.get('email'),password:form.get('password')}}catch{return new Response(null,{status:400,headers})}
 if(typeof body.email!=='string'||typeof body.password!=='string'||body.email.length>254||body.password.length>1000||body.password.length<8)return Response.json({error:'INVALID_CREDENTIALS'},{status:401,headers});
 const email=body.email.trim().toLowerCase(),key=process.env.SUPABASE_SECRET_KEY;if(!key)return new Response(null,{status:503,headers});
 const digest=createHmac('sha256',key).update(email).digest('hex');
 const rate=await consumeRateLimit('login:'+digest,10,600);if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429,headers:{...headers,'Retry-After':String(rate.retry_after_seconds)}});
 const client=await createServerSupabase(),result=await client.auth.signInWithPassword({email,password:body.password});
 if(result.error||!result.data.user)return Response.json({error:'INVALID_CREDENTIALS'},{status:401,headers});
 const profile=await client.from('profiles').select('status,deleted_at').eq('id',result.data.user.id).maybeSingle();
 if(profile.error||profile.data?.status!=='active'||profile.data.deleted_at){await client.auth.signOut({scope:'local'});return Response.json({error:'INVALID_CREDENTIALS'},{status:401,headers})}
 return Response.json({ok:true},{headers});
}
export const POST=observeOperation('session',run);
