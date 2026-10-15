import {NextResponse,type NextRequest} from 'next/server';
import {createServerClient} from '@supabase/ssr';
import {refreshSession} from './lib/refresh-session.mjs';
import {SUPPORT_COOKIE,openSupport} from './lib/support-session-crypto.mjs';
export async function proxy(request:NextRequest){
 const path=request.nextUrl.pathname;const value=request.cookies.get(SUPPORT_COOKIE)?.value;
 if(value&&path!=='/api/admin/users/return'&&path!=='/support-return'){
  const support=openSupport(value,process.env.SUPABASE_SECRET_KEY);
  if(!['GET','HEAD','OPTIONS'].includes(request.method))return NextResponse.json({error:'SUPPORT_READ_ONLY'},{status:403});
  if(!support||support.expires<Date.now())return NextResponse.redirect(new URL('/support-return',request.url));
  if(path.startsWith('/auth/')||path.startsWith('/api/auth/')||path==='/reset-password')return NextResponse.redirect(new URL('/support-return',request.url));
 }
 if(['GET','HEAD'].includes(request.method)&&!path.startsWith('/auth/')&&!path.startsWith('/api/')&&request.cookies.getAll().some(({name})=>/^sb-.+-auth-token(?:\.\d+)?$/.test(name))){
  try{return await refreshSession(request,NextResponse.next,createServerClient,process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);}
  catch{return new Response('No pudimos comprobar tu sesión. Inténtalo de nuevo.',{status:503,headers:{'Cache-Control':'private, no-store'}});}
 }
 const headers=new Headers(request.headers);headers.set('x-garciloga-path',path);return NextResponse.next({request:{headers}});
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico|social/).*)']};
