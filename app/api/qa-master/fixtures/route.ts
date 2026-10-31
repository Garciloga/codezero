import {NextResponse} from "next/server";
import {createHmac,timingSafeEqual} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
// This module is intentionally JavaScript: shared with the isolated QA runner.
// @ts-expect-error QA fixture module is .mjs with runtime-validated manifests
import {QA_REF,QA_URL,makeRunId,provisionFixture,cleanupFixture,validateManifest} from "../../../../lib/qa-master/provision.mjs";

export const dynamic="force-dynamic";
export const runtime="nodejs";
const BRANCH="feat/nara-qa-master-modular-certification-20261031";
const headers={"Cache-Control":"private, no-store"};
const hidden=()=>new Response(null,{status:404,headers});
const failure=()=>NextResponse.json({ok:false,code:"QA_OPERATION_REJECTED"},{status:422,headers});

function equalsSecret(actual:string,expected:string) {
 const a=Buffer.from(actual),b=Buffer.from(expected);
 return a.length===b.length&&a.length>0&&timingSafeEqual(a,b);
}
function safeContext(req:Request) {
 const agentKey=process.env.GARCILOGA_QA_FIXTURE_AGENT_KEY;
 const serviceKey=process.env.SUPABASE_SECRET_KEY;
 if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!==BRANCH||
    process.env.CODEZERO_ENVIRONMENT!=="sandbox"||
    process.env.GARCILOGA_QA_MASTER_ATTEST!=="1"||
    process.env.GARCILOGA_QA_AUTONOMOUS_FIXTURES!=="1"||
    process.env.CODEZERO_SANDBOX_PROJECT_REF!==QA_REF||
    process.env.NEXT_PUBLIC_SUPABASE_URL!==QA_URL||
    !agentKey||agentKey.length<48||!serviceKey||serviceKey.length<20)return null;
 const auth=req.headers.get("authorization")??"";
 if(!auth.startsWith("Bearer ")||!equalsSecret(auth.slice(7),agentKey))return null;
 const origin=req.headers.get("origin");
 if(origin&&origin!==new URL(req.url).origin)return null;
 return {agentKey,serviceKey};
}
function summary(manifest:any) {
 return JSON.stringify({
  runId:manifest.runId,createdAt:manifest.createdAt,
  roles:manifest.roles.map((r:any)=>[r.role,r.id]),
  organizations:manifest.organizations.map((o:any)=>[o.code,o.id])
 });
}
function proof(key:string,fixture:any) {
 return createHmac("sha256",key).update(summary(fixture)).digest("hex");
}
export async function POST(req:Request){
 const context=safeContext(req);
 if(!context)return hidden();
 const length=Number(req.headers.get("content-length")??0);
 if(!Number.isFinite(length)||length>14000)return hidden();
 let body:any;try{body=await req.json();}catch{return failure();}
 if(!body||typeof body!=="object"||Array.isArray(body))return failure();
 const admin=createClient(QA_URL,context.serviceKey,{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
 });
 try{
  // The QA admin credential must authenticate against the QA project itself.
  const {error}=await admin.auth.admin.listUsers({page:1,perPage:1});
  if(error)return hidden();
  if(body.action==="create"&&Object.keys(body).length===1){
   const fixture=await provisionFixture(admin,{runId:makeRunId()});
   validateManifest(fixture);
   return NextResponse.json({ok:true,fixture,proof:proof(context.agentKey,fixture)},{headers});
  }
  if(body.action==="cleanup"&&Object.keys(body).length===3){
   const fixture=body.fixture;
   validateManifest(fixture);
   const date=Date.parse(fixture.createdAt??"");
   const age=Date.now()-date;
   if(!Number.isFinite(date)||age<0||age>3600000)return failure();
   const expected=proof(context.agentKey,fixture);
   if(typeof body.proof!=="string"||!equalsSecret(body.proof,expected))return hidden();
   const result=await cleanupFixture(admin,fixture);
   return NextResponse.json({ok:result.ok,failures:result.failures},{headers,status:result.ok?200:500});
  }
 }catch{
  // No error details or temporary credentials are returned to an untrusted caller.
  return failure();
 }
 return failure();
}
