import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";

export const dynamic="force-dynamic";
export const runtime="nodejs";

const QA_URL="https://lfbviwinvgcydgcpfezp.supabase.co";
const blocked=()=>new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});

export async function GET(){
  // The build's client URL is insufficient evidence: a Preview could inherit
  // a production service key. Require QA-admin authentication against QA itself.
  const sha=process.env.VERCEL_GIT_COMMIT_SHA;
  const secret=process.env.SUPABASE_SECRET_KEY;
  if(process.env.VERCEL_ENV!=="preview"||
     process.env.CODEZERO_ENVIRONMENT!=="sandbox"||
     process.env.GARCILOGA_QA_MASTER_ATTEST!=="1"||
     process.env.NEXT_PUBLIC_SUPABASE_URL!==QA_URL||
     !sha||!/^[a-f0-9]{40}$/i.test(sha)||
     !secret||secret.length<20)return blocked();
  try{
    const client=createClient(QA_URL,secret,{
      auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
      global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(6500)})}
    });
    const {error}=await client.auth.admin.listUsers({page:1,perPage:1});
    if(error)return blocked();
  }catch{return blocked();}
  // Never return user records, client tokens, service keys or environment data.
  return NextResponse.json(
    {schemaVersion:1,environment:"qa",projectRef:"lfbviwinvgcydgcpfezp",sha},
    {headers:{"Cache-Control":"private, no-store"}}
  );
}
