import {NextResponse} from "next/server";
import {createServerSupabase} from "../../../../lib/supabase-server";
import {createAdminSupabase,requireOwner} from "../../../../lib/admin";
import {consumeRateLimit} from "../../../../lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{
  status,headers:{"Cache-Control":"private, no-store"}
});

/**
 * Read-only status mirror. ChatGPT connector observations are ATTESTED,
 * not direct API confirmation, not handover certificates, not receipts.
 */
export async function GET(){
  if(process.env.GARCILOGA_NARA_QUEUE_ENABLED!=="1")
    return reply({error:"NOT_FOUND"},404);
  const supabase=await createServerSupabase();
  const {data:{user},error}=await supabase.auth.getUser();
  if(error||!user)return reply({error:"FORBIDDEN"},403);
  try{await requireOwner(user.id);}catch{return reply({error:"FORBIDDEN"},403);}
  const limit=await consumeRateLimit("nara-connector-observations:"+user.id,10,300);
  if(!limit.allowed)return reply({error:"RATE_LIMITED"},429);
  const db=createAdminSupabase();
  const [r,runAudit]=await Promise.all([
    db.rpc("nara_connector_owner_latest",{p_actor:user.id,p_limit:50}),
    db.rpc("nara_connector_owner_runs",{p_actor:user.id,p_limit:12})
  ]);
  if(r.error)return reply({error:"CONNECTOR_OBSERVATIONS_UNAVAILABLE"},503);
  // Missing run-audit migration or a DB fault must never be reported as a
  // verified empty history; keep the observation view available and explicit.
  const runAuditAvailable=!runAudit.error&&Array.isArray(runAudit.data);
  return reply({
    observations:Array.isArray(r.data)?r.data:[],
    runs:runAuditAvailable?runAudit.data:[],
    runAuditAvailable,
    source:"chatgpt_connector_attested",
    providerVerified:false,
    automatedRefreshVerified:false,
    directProviderCoverageVerified:false,
    publishedReceipts:false,
    automaticHandoverAuthorized:false
  });
}
