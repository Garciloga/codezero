import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";

export const dynamic="force-dynamic";
export const runtime="nodejs";

const QA_URL="https://lfbviwinvgcydgcpfezp.supabase.co";
const blocked=(code:string)=>{console.warn('NARA_QA_ATTEST_BLOCKED',code);return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});};

export async function GET(){
  // The build's client URL is insufficient evidence: a Preview could inherit
  // a production service key. Require QA-admin authentication against QA itself.
  const sha=process.env.VERCEL_GIT_COMMIT_SHA;
  const secret=process.env.SUPABASE_SECRET_KEY;
  if(process.env.VERCEL_ENV!=="preview")return blocked("PREVIEW_ONLY");
  if(process.env.CODEZERO_ENVIRONMENT!=="sandbox")return blocked("SANDBOX_ONLY");
  if(process.env.GARCILOGA_QA_MASTER_ATTEST!=="1")return blocked("ATTEST_DISABLED");
  if(process.env.NEXT_PUBLIC_SUPABASE_URL!==QA_URL)return blocked("QA_URL_MISMATCH");
  if(!sha||!/^[a-f0-9]{40}$/i.test(sha))return blocked("SHA_UNAVAILABLE");
  if(!secret||secret.length<20)return blocked("QA_SECRET_UNAVAILABLE");
  try{
    const client=createClient(QA_URL,secret,{
      auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
      global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(6500)})}
    });
    const {error}=await client.auth.admin.listUsers({page:1,perPage:1});
    if(error){
      const known=["bad_jwt","invalid_api_key","user_not_allowed","not_admin","access_denied","unauthorized","unexpected_failure"];
      const kind=known.includes(error.code??"")?error.code:"OTHER";
      console.warn("NARA_QA_ADMIN_REJECTION_CLASS",typeof error.status==="number"?error.status:0,kind);
      return blocked("QA_ADMIN_REJECTED");
    }
  }catch{return blocked("QA_ADMIN_UNAVAILABLE");}
  // Never return user records, client tokens, service keys or environment data.
  return NextResponse.json(
    {schemaVersion:1,environment:"qa",projectRef:"lfbviwinvgcydgcpfezp",sha},
    {headers:{"Cache-Control":"private, no-store"}}
  );
}
