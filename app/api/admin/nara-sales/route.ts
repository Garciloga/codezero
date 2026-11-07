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
    providers:{apollo:process.env.GARCILOGA_APOLLO_API_KEY&&process.env.GARCILOGA_APOLLO_SYNC_ENABLED==='1'?'configured_read_only':'requires_api_key',harkat:'connected_ingest'},
    canDiscover:false,canContact:false,canSpendOnAds:false,
    note:"Harkat recibe prospectos revisados por Nara. Apollo sincroniza cuentas y contactos guardados solo si se configura su clave de lectura; no hay campañas ni envíos."
  });
}
