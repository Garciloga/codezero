import {getServerUser} from '../../../../../../../lib/supabase-server';
import {requireOwner,createAdminSupabase} from '../../../../../../../lib/admin';
import {supportSession} from '../../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../../lib/rate-limit';
import {requireMetaConfig,newMetaState,prepareMetaUrl,META_OAUTH_TTL_MS} from '../../../../../../../lib/nara-copilot/meta-oauth-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow'};
/** User-initiated, owner-scoped OAuth start. No tokens are requested or stored on this endpoint. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return Response.json({error:'UNTRUSTED_ORIGIN'},{status:403,headers});
 const {data:{user},error:authError}=await getServerUser();
 if(authError||!user||await supportSession())return Response.json({error:'UNAUTHORIZED'},{status:401,headers});
 try{await requireOwner(user.id);}catch{return Response.json({error:'FORBIDDEN'},{status:403,headers});}
 const config=requireMetaConfig(req.url);
 if(!config)return Response.json({error:'META_NOT_CONFIGURED'},{status:503,headers});
 let rate;
 try{rate=await consumeRateLimit('nara-meta-oauth:'+user.id,4,3600);}
 catch{return Response.json({error:'RATE_LIMIT_UNAVAILABLE'},{status:503,headers});}
 if(!rate.allowed)return Response.json({error:'RATE_LIMIT'},{status:429,headers});
 const {value,hash}=newMetaState();
 const db=createAdminSupabase();
 const {error}=await db.from('nara_social_oauth_attempts').insert({
  actor_user_id:user.id,provider:'meta',state_hash:hash,status:'pending',
  expires_at:new Date(Date.now()+META_OAUTH_TTL_MS).toISOString(),
 });
 // Fail closed if persistent one-time state is not installed and verified.
 if(error)return Response.json({error:'OAUTH_STATE_STORE_UNAVAILABLE'},{status:503,headers});
 // A same-origin consent handoff makes the next step explicit in browsers that
 // silently abandon an automatic cross-origin POST -> 303 redirect.
 // Only the newly issued one-time OAuth state enters the link, never a token or secret.
 const destination=prepareMetaUrl(config,value);
 const parsed=new URL(destination);
 if(parsed.protocol!=='https:'||parsed.hostname!=='www.facebook.com'||
    !/^\\/v[0-9]{1,2}\\.[0-9]\\/dialog\\/oauth$/.test(parsed.pathname))
   return Response.json({error:'META_AUTH_URL_INVALID'},{status:503,headers});
 const safeUrl=destination.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
 const page=`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Autorizar Meta · Nara Copilot</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#081714;color:#eefaf4;font:16px system-ui,-apple-system,Segoe UI,sans-serif;padding:22px}
main{width:min(100%,560px);padding:clamp(24px,5vw,42px);background:#112720;border:1px solid #355448;border-radius:22px;box-shadow:0 20px 80px #0006}
.eyebrow{font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:#9bd2b4;font-weight:700}
h1{font-size:clamp(25px,5vw,34px);line-height:1.15;margin:18px 0}
p{color:#c5dfd1;line-height:1.65;margin:16px 0 26px}
.button{display:block;text-align:center;padding:15px 20px;border-radius:12px;background:#5edc96;color:#092016;font-weight:750;text-decoration:none}
.button:hover,.button:focus-visible{background:#8bf0b0;outline:2px solid #b9ffd7;outline-offset:3px}
.back{display:inline-block;margin-top:22px;color:#c5dfd1}
.small{font-size:13px}
</style></head><body><main>
<div class="eyebrow">Garciloga · Nara Copilot · QA</div>
<h1>Continuar con Facebook</h1>
<p>La autorización segura ya está preparada. Abre Meta para elegir las páginas y cuentas profesionales que quieres conectar a Garciloga.</p>
<a class="button" href="${safeUrl}" referrerpolicy="no-referrer" rel="noreferrer noopener">Continuar con Facebook</a>
<p class="small">El enlace es de un solo uso y vence en 10 minutos. No habilita publicaciones automáticas.</p>
<a class="back" href="/admin/marketing/copilot">Volver a Nara Copilot</a>
</main></body></html>`;
 return new Response(page,{status:200,headers:{
  ...headers,
  'Content-Type':'text/html; charset=utf-8',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff',
 }});

}
