/**
 * Real read-only Auth/RLS acceptance check for TWO pre-seeded sandbox tenants.
 * Never uses service_role, never creates accounts, never writes to any database.
 * Not a replacement for manual role mutations, invitations, restores or Stripe Test.
 *
 * Example (protected CI env only):
 * CODEZERO_ENVIRONMENT=sandbox GARCILOGA_RUN_REAL_AUTH_QA=1 \
 * GARCILOGA_TEST_SUPABASE_URL=https://<test-ref>.supabase.co \
 * GARCILOGA_TEST_PROJECT_REF=<test-ref> \
 * GARCILOGA_TEST_PUBLISHABLE_KEY=<test-key> \
 * GARCILOGA_TEST_JWT_ALPHA=<short-lived-test-jwt> \
 * GARCILOGA_TEST_JWT_BETA=<short-lived-test-jwt> \
 * GARCILOGA_TEST_ASSIGNMENT_KEY_ALPHA=<fixture-activity-key> \
 * GARCILOGA_TEST_ASSIGNMENT_KEY_BETA=<fixture-activity-key> \
 * node scripts/garciloga-real-tenant-readonly-check.mjs
 *
 * Do not paste or commit keys/tokens; inject via protected environment secrets.
 */
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import assert from "node:assert/strict";

const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const PROJECT_REF=/^[a-z0-9]{10,30}$/;
const ASSIGNMENT_KEY=/^[a-zA-Z0-9_:.-]{4,150}$/;
const PROD_REF="kwfzhpapvpdatdfwhouf";

export function validateIsolatedTenantEnv(e){
 if(e.CODEZERO_ENVIRONMENT!=="sandbox"||e.GARCILOGA_RUN_REAL_AUTH_QA!=="1"||e.VERCEL_ENV==="production")
   throw Error("ISOLATED_SANDBOX_FLAG_REQUIRED");
 const url=e.GARCILOGA_TEST_SUPABASE_URL;
 let target;
 try {target=new URL(url);}catch{throw Error("INVALID_SANDBOX_URL");}
 if(target.protocol!=="https:"||target.port||target.username||target.password||target.pathname!=="/"||target.search||target.hash)
   throw Error("INVALID_SANDBOX_URL");
 const ref=e.GARCILOGA_TEST_PROJECT_REF;
 if(!PROJECT_REF.test(ref||"")||ref===PROD_REF||target.hostname!==ref+".supabase.co")
   throw Error("PROJECT_REFERENCE_MISMATCH_OR_PRODUCTION");
 if(!e.GARCILOGA_TEST_PUBLISHABLE_KEY||!e.GARCILOGA_TEST_JWT_ALPHA||!e.GARCILOGA_TEST_JWT_BETA)
   throw Error("MISSING_TEST_AUTH");
 if(e.GARCILOGA_TEST_JWT_ALPHA===e.GARCILOGA_TEST_JWT_BETA)
   throw Error("SHARED_TEST_IDENTITY");
 for(const key of [e.GARCILOGA_TEST_ASSIGNMENT_KEY_ALPHA,e.GARCILOGA_TEST_ASSIGNMENT_KEY_BETA])
   if(!ASSIGNMENT_KEY.test(key||""))throw Error("MISSING_SANDBOX_ASSIGNMENT_FIXTURE");
 if(e.GARCILOGA_TEST_ASSIGNMENT_KEY_ALPHA===e.GARCILOGA_TEST_ASSIGNMENT_KEY_BETA)
   throw Error("SHARED_TEST_FIXTURE");
 return {url:target.origin,ref};
}

export async function runReadOnlyTenantAcceptance(e=process.env){
 const {url}=validateIsolatedTenantEnv(e);
 const {createClient}=await import("@supabase/supabase-js");
 const mk=(token)=>createClient(url,e.GARCILOGA_TEST_PUBLISHABLE_KEY,{
  auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false},
  global:{headers:{Authorization:"Bearer "+token}}
 });
 const alpha=mk(e.GARCILOGA_TEST_JWT_ALPHA),beta=mk(e.GARCILOGA_TEST_JWT_BETA);
 const read=(client,table,col,val)=>client.from(table).select("id").eq(col,val).limit(2);
 const who=async(client,jwt)=>{
  const {data,error}=await client.auth.getUser(jwt);
  if(error||!data?.user?.id||!UUID.test(data.user.id))throw Error("TEST_JWT_AUTH_FAILED");
  return data.user.id;
 };
 const [idA,idB]=await Promise.all([who(alpha,e.GARCILOGA_TEST_JWT_ALPHA),who(beta,e.GARCILOGA_TEST_JWT_BETA)]);
 if(idA===idB)throw Error("TEST_SUBJECTS_NOT_DISTINCT");
 const query=async(client,table,select,field,id)=>{
   const {data,error}=await client.from(table).select(select).eq(field,id).limit(100);
   if(error)throw Error("SANDBOX_QUERY_FAILED:"+table+":"+error.code);
   return data;
 };
 const ownProfileA=await query(alpha,"profiles","id","id",idA);
 const ownProfileB=await query(beta,"profiles","id","id",idB);
 assert.equal(ownProfileA.length,1,"Alpha cannot see own profile");
 assert.equal(ownProfileB.length,1,"Beta cannot see own profile");
 assert.equal((await query(alpha,"profiles","id","id",idB)).length,0,"Alpha sees Beta private profile");
 assert.equal((await query(beta,"profiles","id","id",idA)).length,0,"Beta sees Alpha private profile");
 const membershipsA=await query(alpha,"organization_memberships","organization_id,user_id","user_id",idA);
 const membershipsB=await query(beta,"organization_memberships","organization_id,user_id","user_id",idB);
 if(!membershipsA.length||!membershipsB.length)throw Error("UNSEEDED_MEMBERSHIP_NOT_ACCEPTANCE");
 const orgA=membershipsA[0].organization_id,orgB=membershipsB[0].organization_id;
 if(orgA===orgB||!UUID.test(orgA)||!UUID.test(orgB))throw Error("TENANTS_NOT_INDEPENDENT");
 assert.equal((await query(alpha,"organization_memberships","organization_id","organization_id",orgB)).length,0,
   "Alpha can see foreign tenant memberships");
 assert.equal((await query(beta,"organization_memberships","organization_id","organization_id",orgA)).length,0,
   "Beta can see foreign tenant memberships");
 const assignmentA=e.GARCILOGA_TEST_ASSIGNMENT_KEY_ALPHA,assignmentB=e.GARCILOGA_TEST_ASSIGNMENT_KEY_BETA;
 for(const [client,ownKey,foreignKey,ownUid,ownOrg,foreignOrg] of [
    [alpha,assignmentA,assignmentB,idA,orgA,orgB],[beta,assignmentB,assignmentA,idB,orgB,orgA]]){
    const {data,error}=await client.from("learning_assignments")
       .select("activity_key,user_id,organization_id")
       .eq("activity_key",ownKey).eq("user_id",ownUid).eq("organization_id",ownOrg).limit(2);
    if(error)throw Error("ASSIGNMENT_QUERY_FAILED:"+error.code);
    assert.equal(data.length,1,"Own seeded assignment must be visible");
    assert.equal(data[0].user_id,ownUid,"Own assignment must be owned by the signed-in test subject");
    assert.equal(data[0].organization_id,ownOrg,"Own assignment tenant mismatch");
    const other=await client.from("learning_assignments")
       .select("activity_key").eq("organization_id",foreignOrg).eq("activity_key",foreignKey).limit(2);
    if(other.error)throw Error("CROSS_ASSIGNMENT_QUERY_FAILED:"+other.error.code);
    assert.equal(other.data.length,0,"Foreign tenant assignment visible");
 }
 console.log("PASS sandbox real Auth/RLS reads: two distinct JWTs, profiles, memberships and seeded assignments; no writes");
 return {realAuthReadChecks:true,tenants:2,writeChecks:false,revocationChecks:false,serverMutationChecks:false};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  runReadOnlyTenantAcceptance().catch(e=>{
    console.error("FAIL sandbox Auth/RLS acceptance:",e.message);
    process.exitCode=1;
  });
}
