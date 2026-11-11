import {redirect,notFound} from "next/navigation";
import {createAdminSupabase} from "../../../lib/admin";
export const dynamic="force-dynamic";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function PresenceQrLanding({params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 if(!UUID.test(token))notFound();
 const {data,error}=await createAdminSupabase().from("tt_presence_shield_challenges")
  .select("organization_id,expires_at").eq("token",token).maybeSingle();
 if(error||!data||Date.parse(data.expires_at)<=Date.now())notFound();
 redirect("/asistencia?empresa="+encodeURIComponent(data.organization_id)+"&presenceToken="+encodeURIComponent(token));
}
