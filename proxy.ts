import {NextResponse,type NextRequest} from 'next/server';
import {SUPPORT_COOKIE,openSupport} from './lib/support-session-crypto.mjs';
import {canonicalRedirect} from './lib/custom-domain';
import {refreshSession} from './lib/session-proxy';
import {hasUnsafePathSeparator} from './lib/malformed-path';
export async function proxy(request:NextRequest){
 const path=request.nextUrl.pathname;
 // Nara remains unavailable until a deliberate, separate global release.
 if(process.env.GARCILOGA_NARA_ENABLED!=='1'){
  if(/^\/api\/(?:nara(?:\/|$)|admin\/nara(?:-|\/|$)|cron\/nara(?:-|\/|$))/.test(path))return NextResponse.json({error:'NARA_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'no-store'}});
  if(/^\/(?:nara(?:\/|$)|admin\/nara(?:-|\/|$))/.test(path))return NextResponse.redirect(new URL(path.startsWith('/admin/')?'/admin':'/help',request.url),307);
 }
 // Reject malformed paths rather than letting Next resolve nonexistent pages such as /pricing%5C.
 if(hasUnsafePathSeparator(path))return new Response('Invalid request path',{status:400,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 // Own domain: production *.vercel.app GET/HEAD move to the canonical host; webhooks and APIs never do.
 const canonical=canonicalRedirect(process.env,{method:request.method,host:request.headers.get('host'),pathname:path,search:request.nextUrl.search});if(canonical)return NextResponse.redirect(canonical,308);
 const value=request.cookies.get(SUPPORT_COOKIE)?.value;
 if(value&&path!=='/api/admin/users/return'&&path!=='/support-return'){
  const support=openSupport(value,process.env.SUPABASE_SECRET_KEY);
  if(!['GET','HEAD','OPTIONS'].includes(request.method))return NextResponse.json({error:'SUPPORT_READ_ONLY'},{status:403});
  if(!support||support.expires<Date.now())return NextResponse.redirect(new URL('/support-return',request.url));
  if(path.startsWith('/auth/')||path.startsWith('/api/auth/')||path==='/reset-password')return NextResponse.redirect(new URL('/support-return',request.url));
 }
 const headers=new Headers(request.headers);headers.set('x-garciloga-path',path);
 if(path.startsWith('/service-360/web/')||path.startsWith('/api/service-360/web/')){
  headers.set('x-service360-language',request.nextUrl.searchParams.get('lang')??'es');
  return NextResponse.next({request:{headers}});
 }
 return refreshSession(request,headers);
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico|social/).*)']};
