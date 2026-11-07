import {NextResponse} from "next/server";
import {createServerSupabase} from "../../../../lib/supabase-server";
import {requireOwner} from "../../../../lib/admin";
import {INITIAL_SALES_POLICY} from "../../../../lib/nara/sales/guardrails";
import {NARA_SALES_PHASE} from "../../../../lib/nara/sales/domain";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(value:unknown,status=200)=>NextResponse.json(value,{
  status,headers:{"Cache-Control":"private, no-store"}
});

/** Read-only, owner-only blueprint. No live prospecting, persistence or outbound. */
export async function GET(){
  if (process.env.GARCILOGA_NARA_SALES_READONLY_ENABLED!=="1")
    return reply({error:"NOT_FOUND"},404);
  const supabase=await createServerSupabase();
  const {data:{user},error}=await supabase.auth.getUser();
  if (error||!user) return reply({error:"FORBIDDEN"},403);
  try{await requireOwner(user.id);}catch{return reply({error:"FORBIDDEN"},403);}
  return reply({
    phase:NARA_SALES_PHASE,
    enabled:false,
    policy:INITIAL_SALES_POLICY,
    providers:{apollo:"not_connected",harkat:"adapter_not_implemented"},
    canDiscover:false,canContact:false,canSpendOnAds:false,
    note:"Arquitectura disponible; no existen conectores comerciales activos."
  });
}
