#!/usr/bin/env node
/**
 * End-to-end QA slice on a disposable CLI Supabase stack:
 * real GoTrue/Mailpit confirmation + real JWT/PostgREST RLS +
 * an actual Next.js HTTP route's Origin checks.
 * Never contacts production or a hosted service; no release certification.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { validateLocalQa, readSupabaseLocalStatus } from "./garciloga-local-qa-guard.mjs";

const LOCAL_APP = "http://127.0.0.1:3000";
const DB_CONTAINER = "supabase_db_codezero-workspace-sandbox";
const ROOT = new URL("../", import.meta.url);
const pause = ms => new Promise(ok => setTimeout(ok, ms));
const fail = code => { throw Error(code); };
const uuid = s => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f-]{27,28}$/i.test(s);
const clientOptions = {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const safeLocal = raw => {
  const u = new URL(raw);
  return u.protocol==="http:" && u.hostname==="127.0.0.1"
    && !u.username && !u.password && !u.search && !u.hash
    && u.pathname === "/";
};
function command(exe,args,{input,timeout=45000,env}={}){
  const result=spawnSync(exe,args,{cwd:ROOT,encoding:"utf8",timeout,maxBuffer:12_000_000,
    input,env:env??process.env,windowsHide:true});
  if(result.error||result.status!==0)fail("LOCAL_QA_COMMAND_FAILED");
  return result.stdout.trim();
}
function postgres(sql){
  command("docker",["exec","-i",DB_CONTAINER,"psql","-X","-q","-v","ON_ERROR_STOP=1",
    "-U","postgres","-d","postgres"],{input:sql});
}
function inspectStack(){
  if(process.env.GITHUB_ACTIONS!=="true" || process.env.GARCILOGA_QA_SCOPE!=="isolated-local")
    fail("LOCAL_QA_CI_ONLY");
  const inspect=command("docker",["inspect","--format","{{.Name}}|{{.State.Status}}",DB_CONTAINER]);
  if(inspect!=="/"+DB_CONTAINER+"|running")fail("LOCAL_DB_IDENTITY_MISMATCH");
  const status=readSupabaseLocalStatus();
  if(!status.anonKey||!safeLocal(status.apiUrl)||!safeLocal(status.mailpitUrl)
    ||new URL(status.apiUrl).port!=="54321"
    ||new URL(status.mailpitUrl).port!=="54324"
    ||!validateLocalQa({...status,appUrl:LOCAL_APP,env:process.env}).safe_to_run_local_auth_qa)
    fail("LOCAL_QA_TARGET_DENIED");
  return status;
}
async function mail(email,base){
  for(let tries=0;tries<30;tries++){
    const list=await fetch(base+"/api/v1/search?query="+encodeURIComponent("to:"+email)+"&limit=1");
    if(!list.ok)fail("LOCAL_MAILPIT_UNAVAILABLE");
    const body=await list.json();
    if(body.messages?.length){
      const id=body.messages[0].ID;
      if(!/^[a-zA-Z0-9-]+$/.test(id??""))fail("LOCAL_MAIL_ID_DENIED");
      const detail=await fetch(base+"/api/v1/message/"+id);
      if(!detail.ok)fail("LOCAL_MAIL_READ_FAILED");
      const msg=await detail.json();
      const matches=([msg.Text,msg.HTML].filter(Boolean).join("\n").match(/https?:\/\/[^\s"'<>]+/g)||[]);
      for(const raw of matches){
        try {
          const u=new URL(raw.replaceAll("&amp;","&").replaceAll("&#38;","&"));
          if(u.origin==="http://127.0.0.1:54321"&&u.pathname==="/auth/v1/verify"
             &&u.searchParams.get("type")==="signup")return u;
        }catch{}
      }
      fail("LOCAL_MAIL_CONFIRMATION_LINK_MISSING");
    }
    await pause(1000);
  }
  fail("LOCAL_CONFIRMATION_EMAIL_MISSING");
}
async function enroll(status){
  const c=createClient(status.apiUrl,status.anonKey,clientOptions);
  const email="garciloga-tenant-"+randomUUID()+"@example.invalid";
  const ephemeralCredential=["Local","QA",randomUUID(),"9!"].join("-");
  const signup=await c.auth.signUp({email,password:ephemeralCredential,options:{emailRedirectTo:LOCAL_APP+"/inicio"}});
  if(signup.error||!uuid(signup.data.user?.id)||signup.data.session)fail("LOCAL_SIGNUP_CONTRACT_FAILED");
  const link=await mail(email,status.mailpitUrl.replace(/\/$/,""));
  const confirmed=await fetch(link,{redirect:"manual"});
  if(confirmed.status<200||confirmed.status>=400)fail("LOCAL_CONFIRMATION_FAILED");
  const login=await c.auth.signInWithPassword({email,password:ephemeralCredential});
  if(login.error||login.data.user?.id!==signup.data.user.id)fail("LOCAL_LOGIN_FAILED");
  const verified=await c.auth.getUser();
  if(verified.error||verified.data.user?.id!==login.data.user.id)fail("LOCAL_AUTH_GET_USER_FAILED");
  return {client:c,id:login.data.user.id};
}
async function records(client){
  return await client.from("garciloga_qa_e2e_records").select("tenant_id,test_label");
}
async function waitForRest(client){
  for(let i=0;i<20;i++){
    const v=await records(client);
    if(!v.error)return;
    await pause(750);
  }
  fail("LOCAL_POSTGREST_SCHEMA_UNAVAILABLE");
}
async function rls(status) {
  const a=await enroll(status),b=await enroll(status);
  if(a.id===b.id)fail("LOCAL_DISTINCT_USERS_REQUIRED");
  const orgA=randomUUID(),orgB=randomUUID();
  const fixture=readFileSync(new URL("../supabase/local_qa_drafts/080_auth_rls_http_e2e.DRAFT.sql",import.meta.url),"utf8");
  if(!fixture.startsWith("-- ISOLATED CI FIXTURE ONLY."))fail("LOCAL_FIXTURE_MARKER_MISSING");
  postgres(fixture.replace("BEGIN;\n","BEGIN;\nSET LOCAL garciloga.local_qa_e2e = 'codezero-workspace-sandbox';\n"));
  postgres("BEGIN;\n"+
    "INSERT INTO public.garciloga_qa_e2e_members(user_id,tenant_id) VALUES"+
    "('"+a.id+"','"+orgA+"'),('"+b.id+"','"+orgB+"');\n"+
    "INSERT INTO public.garciloga_qa_e2e_records(tenant_id,test_label) VALUES"+
    "('"+orgA+"','tenant_A'),('"+orgB+"','tenant_B');\n"+
    "COMMIT;\nNOTIFY pgrst,'reload schema';\n");
  await waitForRest(a.client);
  const readsA=await records(a.client), readsB=await records(b.client);
  assert.equal(readsA.error,null,"A query must be allowed");
  assert.equal(readsB.error,null,"B query must be allowed");
  assert.deepEqual(readsA.data.map(x=>x.test_label),["tenant_A"]);
  assert.deepEqual(readsB.data.map(x=>x.test_label),["tenant_B"]);
  const cross=await b.client.from("garciloga_qa_e2e_records")
    .insert({tenant_id:orgA,test_label:"cross_tenant_denied"});
  assert.ok(cross.error,"B cannot insert documents in tenant A");
  const own=await a.client.from("garciloga_qa_e2e_records")
    .insert({tenant_id:orgA,test_label:"own_tenant_ok"});
  assert.equal(own.error,null,"A can insert own data");
  const anon=createClient(status.apiUrl,status.anonKey,clientOptions);
  const unauth=await records(anon);
  assert.ok(unauth.error||unauth.data.length===0,"Anon cannot read tenant evidence");
  postgres("UPDATE public.garciloga_qa_e2e_members SET active=false WHERE user_id='"+a.id+"';");
  const suspended=await records(a.client);
  assert.equal(suspended.error,null);
  assert.equal(suspended.data.length,0,"Deactivated membership must lose access immediately");
  const suspendedWrite=await a.client.from("garciloga_qa_e2e_records")
    .insert({tenant_id:orgA,test_label:"blocked_after_deactivation"});
  assert.ok(suspendedWrite.error,"Deactivated member must not write");
  const unaffected=await records(b.client);
  assert.deepEqual(unaffected.data.map(x=>x.test_label),["tenant_B"]);
  const logout=await b.client.auth.signOut();
  assert.equal(logout.error,null,"Local signout must succeed");
  const afterLogout=await records(b.client);
  assert.ok(afterLogout.error||afterLogout.data.length===0,"Signed-out client cannot read");
  console.log("LOCAL_REAL_AUTH_POSTGREST_RLS_PASS: 2 signed-in confirmed users, 2 tenants, denied cross-tenant/anonymous/deactivated/session access");
}
function localNextEnv(status){
  const raw=command("supabase",["status","-o","env"]);
  const vars=Object.create(null);
  for(const line of raw.split(/\r?\n/)){
    const match=/^([A-Z_]+)=(.*)$/.exec(line.trim());
    if(match)vars[match[1]]=match[2].replace(/^"|"$/g,"");
  }
  if(vars.API_URL!==status.apiUrl||!vars.ANON_KEY&&!vars.PUBLISHABLE_KEY)
    fail("LOCAL_APP_AUTH_KEYS_UNAVAILABLE");
  // Supabase CLI keys are used only in the disposable runner environment.
  return {...process.env,
    NEXT_PUBLIC_SUPABASE_URL:status.apiUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:status.anonKey,
    NEXT_PUBLIC_APP_URL:LOCAL_APP,
    SUPABASE_SECRET_KEY:vars.SECRET_KEY||vars.SERVICE_ROLE_KEY||"sb_secret_local_e2e_placeholder",
    NODE_ENV:"production"};
}
async function httpCsrf(status){
  const env=localNextEnv(status);
  command("npm",["run","build"],{timeout:240000,env});
  const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3000"],
    {cwd:ROOT,env,stdio:"ignore"});
  try {
    let live=false;
    for(let i=0;i<40;i++){
      try {const r=await fetch(LOCAL_APP+"/login");if(r.status<500){live=true;break;}}catch{}
      await pause(1000);
    }
    if(!live)fail("LOCAL_NEXT_NOT_READY");
    const endpoint=LOCAL_APP+"/api/auth/signout";
    for(const headers of [
      {"x-forwarded-host":"evil.invalid","x-forwarded-proto":"https",origin:"https://evil.invalid"},
      {"x-forwarded-host":"evil.invalid","x-forwarded-proto":"https"},
      {origin:"null"}
    ]){
      const response=await fetch(endpoint,{method:"POST",headers,redirect:"manual"});
      assert.equal(response.status,403,"CSRF must reject missing/forged Origin");
    }
    const sameOrigin=await fetch(endpoint,{method:"POST",headers:{origin:LOCAL_APP},redirect:"manual"});
    assert.ok([303,503].includes(sameOrigin.status),
      "Genuine same-origin request must reach the auth handler; not a CSRF denial");
    console.log("LOCAL_REAL_NEXT_HTTP_CSRF_PASS: live route rejects spoofed origins; real Origin reaches handler");
  } finally {
    server.kill("SIGTERM");
  }
}
try {
  if(process.argv.length!==3||process.argv[2]!=="--run")fail("LOCAL_EXPLICIT_RUN_REQUIRED");
  const status=inspectStack();
  await rls(status);
  await httpCsrf(status);
  console.log("LOCAL_E2E_SLICE_PASS; NOT A COMMERCIAL/PRODUCTION E2E CERTIFICATION");
} catch(e) {
  // Never print URLs from mail, tokens, passwords, environment values or SQL.
  const code=/^LOCAL_[A-Z0-9_]+$/.test(e?.message||"")?e.message:"LOCAL_E2E_VALIDATION_FAILED";
  console.error(code);
  process.exitCode=1;
}
