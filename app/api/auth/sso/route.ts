import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {domainOf,ssoEnabled} from '../../../../lib/integrations-core';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';

/** RV-3 SSO: solo para dominios verificados y habilitados por Garciloga; requiere SAML activo en Supabase. */
export async function POST(req:Request){
 if(!ssoEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const form=await req.formData().catch(()=>null);const domain=domainOf(String(form?.get('email')??''));
 const back=(error:string)=>Response.redirect(new URL('/login?sso='+error,req.url),303);
 if(!domain)return back('invalid');
 const ip=(req.headers.get('x-forwarded-for')??'').split(',')[0].trim()||'unknown';
 const rate=await consumeRateLimit('sso:'+ip,20,600);if(!rate.allowed)return back('rate');
 const {data:available}=await createAdminSupabase().rpc('sso_available',{p_domain:domain});if(!available)return back('unavailable');
 const supabase=await createServerSupabase();
 const {data,error}=await supabase.auth.signInWithSSO({domain,options:{redirectTo:new URL('/auth/sso/callback',process.env.NEXT_PUBLIC_APP_URL??req.url).toString()}});
 if(error||!data?.url)return back('unavailable');
 return Response.redirect(data.url,303);
}
