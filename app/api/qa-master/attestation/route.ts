import {NextResponse} from "next/server";

export const dynamic="force-dynamic";
export const runtime="nodejs";

export async function GET(){
  // Hard-fail on production, unknown preview branches and mismatched DB bindings.
  // This endpoint never reveals credentials, secrets, account IDs or metadata.
  const qa="https://lfbviwinvgcydgcpfezp.supabase.co";
  const sha=process.env.VERCEL_GIT_COMMIT_SHA;
  if(process.env.VERCEL_ENV!=="preview"||
     process.env.CODEZERO_ENVIRONMENT!=="sandbox"||
     process.env.GARCILOGA_QA_MASTER_ATTEST!=="1"||
     process.env.NEXT_PUBLIC_SUPABASE_URL!==qa||
     !sha||!/^[a-f0-9]{40}$/i.test(sha)){
    return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
  }
  return NextResponse.json({schemaVersion:1,environment:"qa",projectRef:"lfbviwinvgcydgcpfezp",sha},{
    headers:{"Cache-Control":"private, no-store"}
  });
}
