import {createHmac} from "node:crypto";
import {createAdminSupabase} from "../../../../../lib/admin";
import {boundedForm} from "../../../../../lib/bounded-form";
import {consumeRateLimit} from "../../../../../lib/rate-limit";
import {isTrustedBrowserRequest} from "../../../../../lib/security";
import {GARCILOGA_AUTH_FROM,garcilogaAppOrigin,garcilogaRecoveryLink,garcilogaRecoveryMessage} from "../../../../../lib/garciloga-auth-recovery";

export const runtime = "nodejs";
const headers = {"Cache-Control":"private, no-store"};
const generic = () => Response.json({ok:true},{headers});

/**
 * Branded password recovery. Generates a one-use recovery hash via Supabase,
 * then sends through Resend directly; Supabase SMTP is never called here.
 * Response is indistinguishable for unknown, inactive or existing accounts.
 */
export async function POST(req:Request) {
  if (!isTrustedBrowserRequest(req)) return new Response(null,{status:403,headers});
  if (process.env.GARCILOGA_AUTH_EMAIL_RESEND!=="1") {
    return Response.json({error:"RECOVERY_PROVIDER_NOT_CONFIGURED"},{status:503,headers});
  }
  const key=process.env.RESEND_API_KEY,secret=process.env.SUPABASE_SECRET_KEY;
  if (!key||!secret) return Response.json({error:"RECOVERY_UNAVAILABLE"},{status:503,headers});
  let origin:string;
  try {origin=garcilogaAppOrigin(process.env.NEXT_PUBLIC_APP_URL);}
  catch {return Response.json({error:"RECOVERY_UNAVAILABLE"},{status:503,headers});}
  const form=await boundedForm(req,3000).catch(()=>null);
  if (!form) return new Response(null,{status:400,headers});
  const raw=form.get("email");
  const email=typeof raw==="string"?raw.trim().toLowerCase():"";
  if (!/^[^\s@]{1,64}@[^\s@]{1,180}\.[^\s@]{2,}$/u.test(email)||email.length>254) {
    return generic();
  }
  const digest=createHmac("sha256",secret).update(email).digest("hex");
  try {
    const [local,global]=await Promise.all([
      consumeRateLimit("garciloga-auth-recovery:"+digest,3,3600),
      consumeRateLimit("garciloga-auth-recovery-global",240,3600),
    ]);
    if (!local.allowed||!global.allowed) return generic();
  } catch {return Response.json({error:"RECOVERY_UNAVAILABLE"},{status:503,headers});}

  try {
    const admin=createAdminSupabase();
    const {data,error}=await admin.auth.admin.generateLink({type:"recovery",email});
    if (error||!data?.properties?.hashed_token) return generic();
    const hash=data.properties.hashed_token;
    const link=garcilogaRecoveryLink(origin,hash);
    const mail=garcilogaRecoveryMessage(link);
    const response=await fetch("https://api.resend.com/emails",{
      method:"POST",
      headers:{
        Authorization:"Bearer "+key,
        "Content-Type":"application/json",
        "Idempotency-Key":"garciloga-auth-recovery-"+createHmac("sha256",secret).update(hash).digest("hex"),
      },
      body:JSON.stringify({from:GARCILOGA_AUTH_FROM,to:[email],...mail}),
      signal:AbortSignal.timeout(10000),
    });
    if (!response.ok) console.error("GARCILOGA_AUTH_RECOVERY_PROVIDER_FAILED",response.status);
  } catch {
    // Never print an email address or a token; do not reveal account existence.
    console.error("GARCILOGA_AUTH_RECOVERY_UNAVAILABLE");
  }
  return generic();
}
