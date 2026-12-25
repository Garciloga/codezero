import {randomBytes} from "node:crypto";
import {createAdminSupabase} from "../../lib/admin";
import {isTrustedBrowserRequest} from "../../lib/security";
import {consumeRateLimit} from "../../lib/rate-limit";
import {openPresenceDisplay} from "../../lib/time-tracking/presence-display-token";
import {qrModules} from "../../lib/time-tracking/qr-matrix";
import {json,readJson} from "../../lib/time-tracking/server";

export const dynamic="force-dynamic";
export const runtime="nodejs";

// Standalone HTML intentionally bypasses the authenticated React app shell, analytics,
// navigation and local storage. The fragment never reaches the GET request.
const COPY={
 es:{qr:"Código QR de presencia temporal",idle:"Pantalla inactiva. Abre el enlace completo de activación.",updating:"Actualizando código…",scan:"Escanea para registrar tu presencia",retry:"QR no disponible. Reintentando…"},
 en:{qr:"Temporary presence QR code",idle:"Screen inactive. Open the complete activation link.",updating:"Updating code…",scan:"Scan to record your presence",retry:"QR unavailable. Retrying…"},
 pt:{qr:"Código QR de presença temporário",idle:"Tela inativa. Abra o link completo de ativação.",updating:"Atualizando código…",scan:"Escaneie para registrar sua presença",retry:"QR indisponível. Tentando novamente…"},
 fr:{qr:"Code QR de présence temporaire",idle:"Écran inactif. Ouvrez le lien d’activation complet.",updating:"Mise à jour du code…",scan:"Scannez pour enregistrer votre présence",retry:"QR indisponible. Nouvelle tentative…"},
} as const;
export function GET(req?:Request){
 // This page has no session or cookies: the display's own browser language decides.
 const wanted=(req?.headers.get("accept-language")??"es").slice(0,2).toLowerCase();
 const lang=(wanted in COPY?wanted:"es") as keyof typeof COPY,copy=COPY[lang];
 const nonce=randomBytes(18).toString("base64");
 const html=`<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive">
 <meta name="referrer" content="no-referrer"><title>Garciloga · Presence Shield</title>
 <style nonce="${nonce}">
 *{box-sizing:border-box}html,body{margin:0;min-height:100%;background:#071b15;color:#e9f8f0;font-family:system-ui,sans-serif}
 main{min-height:100dvh;display:grid;place-content:center;justify-items:center;gap:1.25rem;padding:1rem;text-align:center}
 svg{width:min(76vw,76dvh,640px);height:auto;background:white;border-radius:18px}
 #qr[hidden]{display:none}p{margin:0;font-size:clamp(1rem,2.2vw,1.4rem)}#status{color:#c6d8d0}
 </style></head><body><main>
 <svg id="qr" hidden viewBox="0 0 41 41" role="img" aria-label="${copy.qr}"><rect width="41" height="41" fill="white"/><path id="modules" fill="#071c2e"/></svg>
 <p id="status" role="status">${copy.idle}</p>
 </main><script nonce="${nonce}">
 (function(){
  "use strict";
  let token=location.hash.slice(1),timer,controller,stopped=false;
  const qr=document.getElementById("qr"),modules=document.getElementById("modules"),status=document.getElementById("status");
  function clearQr(){qr.setAttribute("hidden","");modules.removeAttribute("d");}
  function stop(){stopped=true;token="";clearTimeout(timer);if(controller)controller.abort();clearQr();status.textContent="${copy.idle}";}
  // Always remove the whole secret before any network request. No cookie, browser
  // storage, URL parameter or server-rendered content can restore it after reload.
  try{history.replaceState(null,"",location.pathname);}catch{stop();return;}
  window.addEventListener("pagehide",stop);
  window.addEventListener("pageshow",function(e){if(e.persisted)stop();});
  // Re-entering the complete link in the same tab is a fresh activation, not a restore.
  window.addEventListener("hashchange",function(){stop();if(/^[A-Za-z0-9_-]{1,1024}$/.test(location.hash.slice(1)))location.reload();else history.replaceState(null,"",location.pathname);});
  if(!/^[A-Za-z0-9_-]{1,1024}$/.test(token)){stop();return;}
  async function rotate(){
   if(stopped)return;
   clearQr();status.textContent="${copy.updating}";
   controller=new AbortController();
   const timeout=setTimeout(function(){controller.abort();},8000);
   try{
    const response=await fetch("/presence-screen",{method:"POST",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:token}),signal:controller.signal});
    if(stopped)return;
    if([400,401,403,409,410].includes(response.status)){stop();return;}
    if(!response.ok)throw Error("unavailable");
    const data=await response.json();
    if(stopped)return;
    if(typeof data.path!=="string"||!Number.isFinite(Date.parse(data.expiresAt))||Date.parse(data.expiresAt)<=Date.now())throw Error("expired");
    if(!document.hidden){modules.setAttribute("d",data.path);qr.removeAttribute("hidden");status.textContent="${copy.scan}";}
    timer=setTimeout(rotate,Math.min(10000,Math.max(0,Date.parse(data.expiresAt)-Date.now())));
   }catch{
    if(stopped)return;
    clearQr();status.textContent="${copy.retry}";timer=setTimeout(rotate,10000);
   }finally{clearTimeout(timeout);}
  }
  // When the screen sleeps or becomes backgrounded, immediately hide the old QR.
  document.addEventListener("visibilitychange",function(){if(document.hidden)clearQr();});
  void rotate();
 })();
 </script></body></html>`;
 return new Response(html,{headers:{
  "Content-Type":"text/html; charset=utf-8","Vary":"Accept-Language","Cache-Control":"private, no-store, max-age=0",
  "Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow, noarchive",
  "X-Frame-Options":"DENY","X-Content-Type-Options":"nosniff",
  "Content-Security-Policy":`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`
 }});
}

export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return json({error:"INVALID_ORIGIN"},403);
 try{
  const body=await readJson(req,2048),grant=openPresenceDisplay(body?.token);
  if(!grant)return json({error:"DISPLAY_EXPIRED"},410);
  const limit=await consumeRateLimit("presence-display:"+grant.id,80,600);
  if(!limit.allowed)return json({error:"RATE_LIMITED"},429);
  const {data,error}=await createAdminSupabase().rpc("tt_issue_presence_display_challenge",{p_org:grant.organizationId,p_branch:grant.branchId,p_actor:grant.actorId});
  if(error)return json({error:"DISPLAY_UNAVAILABLE"},503);
  const challenge=Array.isArray(data)?data[0]:null;
  if(!challenge)return json({error:"DISPLAY_REVOKED"},403);
  const matrix=qrModules("https://garciloga.com/p/"+challenge.token);
  const squares:string[]=[];
  for(let y=0;y<matrix.length;y++)for(let x=0;x<matrix.length;x++)if(matrix[y][x])squares.push(`M${x+4} ${y+4}h1v1h-1z`);
  return json({path:squares.join(""),expiresAt:challenge.expires_at});
 }catch{return json({error:"DISPLAY_UNAVAILABLE"},503);}
}
