import {NextResponse} from "next/server";
import {boundedForm} from "../../../../../lib/bounded-form";
import {isTrustedBrowserRequest} from "../../../../../lib/security";
import {createServerSupabase} from "../../../../../lib/supabase-server";
export const runtime="nodejs";
const noStore={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
const valid=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/i.test(v);

export async function GET(req:Request){
 const token=new URL(req.url).searchParams.get("token_hash");
 const validToken=valid(token);
 // GET never consumes the token. Email security scanners may prefetch links.
 const form=validToken
  ?`<p>Confirma que deseas continuar para definir una contraseña nueva.</p><form action="/api/auth/recovery/confirm" method="post"><input type="hidden" name="token_hash" value="${token}"><button type="submit">Continuar de forma segura</button></form>`
  :`<p>El enlace es inválido o está incompleto. Solicita uno nuevo desde el inicio de sesión.</p><a href="/login">Volver a iniciar sesión</a>`;
 const html=`<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Recuperar acceso · Garciloga</title></head><body style="margin:0;background:#eef4ef;color:#173d30;font-family:Arial,Helvetica,sans-serif;"><main style="max-width:460px;margin:12vh auto;background:#ffffff;border-radius:14px;padding:32px;line-height:1.6;"><h1 style="font-size:28px;">Garciloga</h1><h2 style="font-size:21px;">Restablecer contraseña</h2>${form}<p style="font-size:12px;color:#5f7267;">Nunca compartas tu enlace de recuperación.</p></main><style>button{background:#247650;color:#fff;border:0;border-radius:8px;padding:14px 22px;font-size:16px;cursor:pointer}a{color:#247650}</style></body></html>`;
 return new Response(html,{status:validToken?200:400,headers:{...noStore,"Content-Type":"text/html; charset=utf-8","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}

export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403,headers:noStore});
 const form=await boundedForm(req,2000).catch(()=>null);
 const token=form?.get("token_hash");
 if(!valid(token))return new Response(null,{status:400,headers:noStore});
 const supabase=await createServerSupabase();
 const {error}=await supabase.auth.verifyOtp({token_hash:token,type:"recovery"});
 const response=NextResponse.redirect(new URL(error?"/login?reset=expired":"/reset-password",req.url),303);
 for(const [k,v] of Object.entries(noStore))response.headers.set(k,v);
 return response;
}
