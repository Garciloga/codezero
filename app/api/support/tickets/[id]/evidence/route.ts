import {observeOperation} from "../../../../../../lib/operation-observability";
import { createServerSupabase } from "../../../../../../lib/supabase-server";
import { createAdminSupabase, requireAdmin } from "../../../../../../lib/admin";
import { SUPPORT_EVIDENCE_BUCKET } from "../../../../../../lib/support-evidence";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
type Context = { params: Promise<{id: string}> };
async function handleGET(_request: Request, {params}: Context) {
  const ticketId = Number((await params).id);
  if (!Number.isSafeInteger(ticketId) || ticketId <= 0) return new Response(null, {status:404, headers:noStore});
  const supabase = await createServerSupabase();
  const {data: {user}} = await supabase.auth.getUser();
  if (!user) return new Response(null, {status:401, headers:noStore});
  const admin = createAdminSupabase();
  const {data:profile,error:profileError}=await admin.from("profiles").select("status,deleted_at").eq("id",user.id).maybeSingle();
  if(profileError||profile?.status!=="active"||profile.deleted_at)return new Response(null,{status:404,headers:noStore});
  let {data: ticket} = await supabase.from("support_tickets").select("id,evidence_path")
    .eq("id", ticketId).eq("user_id",user.id).maybeSingle();
  if (!ticket) {
    let operatorRole:string;
    try { operatorRole=(await requireAdmin(user.id)).role; }
    catch { return new Response(null, {status:404, headers:noStore}); }
    const res = await admin.from("support_tickets")
      .select("id,evidence_path,category").eq("id",ticketId).maybeSingle();
    if(res.error||!res.data||(res.data.category==="privacidad"&&operatorRole!=="owner"))
      return new Response(null,{status:404,headers:noStore});
    ticket = res.data;
  }
  if (!ticket?.evidence_path) return new Response(null, {status:404, headers:noStore});
  const {data, error} = await admin.storage.from(SUPPORT_EVIDENCE_BUCKET).download(ticket.evidence_path);
  if (error || !data) return new Response(null, {status:404, headers:noStore});
  return new Response(await data.arrayBuffer(), {headers:{
    ...noStore, "Content-Type": "image/webp",
    "Content-Disposition": 'inline; filename="evidencia.webp"',
    "Content-Security-Policy": "default-src 'none'; sandbox"
  }});
}

export const GET=observeOperation("storage",handleGET,true);
