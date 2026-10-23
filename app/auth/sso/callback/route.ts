import {NextResponse} from 'next/server';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {ssoEnabled} from '../../../../lib/integrations-core';

/** Completa el inicio de sesión SSO (PKCE). La pertenencia a la organización sigue llegando por invitación o SCIM. */
export async function GET(req:Request){
 if(!ssoEnabled())return new Response(null,{status:404});
 const code=new URL(req.url).searchParams.get('code');
 if(!code||code.length>500)return NextResponse.redirect(new URL('/login?sso=invalid',req.url));
 const {error}=await (await createServerSupabase()).auth.exchangeCodeForSession(code);
 return NextResponse.redirect(new URL(error?'/login?sso=unavailable':'/dashboard',process.env.NEXT_PUBLIC_APP_URL??req.url));
}
