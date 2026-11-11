import {createHash} from "node:crypto";
import {NextResponse} from "next/server";
import {createAdminSupabase} from "../../../lib/admin";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function GET(req:Request,{params}:{params:Promise<{code:string}>}){
 const {code}=await params;
 if(!/^p1_[A-Za-z0-9_-]{16}$/.test(code))
  return new Response("Código de presencia inválido",{status:404,headers:{"Cache-Control":"no-store"}});
 const admin=createAdminSupabase();
 const hash=createHash("sha256").update(code).digest("hex");
 const {data,error}=await admin.from("tt_presence_challenges")
  .select("organization_id,branch_id").eq("token_hash",hash)
  .gt("expires_at",new Date().toISOString()).maybeSingle();
 if(error||!data)return new Response("El QR expiró. Escanea el código actualizado.",{
  status:410,headers:{"Cache-Control":"no-store"}
 });
 const {data:settings}=await admin.from("tt_presence_settings").select("enabled")
  .eq("organization_id",data.organization_id).eq("branch_id",data.branch_id).maybeSingle();
 if(!settings?.enabled)return new Response("Código desactivado",{status:410,headers:{"Cache-Control":"no-store"}});
 const url=new URL("/asistencia",req.url);
 url.searchParams.set("empresa",data.organization_id);
 // URL fragment stays in the browser and is not transmitted to /asistencia.
 url.hash="presence="+code;
 const response=NextResponse.redirect(url,307);
 response.headers.set("Cache-Control","private, no-store, max-age=0");
 response.headers.set("Referrer-Policy","no-referrer");
 return response;
}
