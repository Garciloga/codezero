import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validateIsolatedTenantEnv} from "../scripts/garciloga-real-tenant-readonly-check.mjs";

const valid={
 CODEZERO_ENVIRONMENT:"sandbox",GARCILOGA_RUN_REAL_AUTH_QA:"1",
 GARCILOGA_TEST_PROJECT_REF:"sandboxdraftrls01",
 GARCILOGA_TEST_SUPABASE_URL:"https://sandboxdraftrls01.supabase.co",
 GARCILOGA_TEST_PUBLISHABLE_KEY:"fake-public-key",
 GARCILOGA_TEST_JWT_ALPHA:"fake-alpha",
 GARCILOGA_TEST_JWT_BETA:"fake-beta",
 GARCILOGA_TEST_ASSIGNMENT_ALPHA:"00000000-0000-4000-8000-000000000011",
 GARCILOGA_TEST_ASSIGNMENT_BETA:"00000000-0000-4000-8000-000000000022"
};
test("real RLS acceptance requires dedicated sandbox flags, never Vercel production",()=>{
 assert.equal(validateIsolatedTenantEnv(valid).ref,"sandboxdraftrls01");
 for(const altered of [
   {GARCILOGA_RUN_REAL_AUTH_QA:"0"}, {CODEZERO_ENVIRONMENT:"production"},
   {VERCEL_ENV:"production"},{GARCILOGA_TEST_PROJECT_REF:"kwfzhpapvpdatdfwhouf"},
   {GARCILOGA_TEST_SUPABASE_URL:"https://kwfzhpapvpdatdfwhouf.supabase.co"},
   {GARCILOGA_TEST_SUPABASE_URL:"http://sandboxdraftrls01.supabase.co"},
   {GARCILOGA_TEST_SUPABASE_URL:"https://sandboxdraftrls01.supabase.co/path"}
 ])assert.throws(()=>validateIsolatedTenantEnv({...valid,...altered}),
   /ISOLATED_SANDBOX_FLAG_REQUIRED|PROJECT_REFERENCE_MISMATCH_OR_PRODUCTION|INVALID_SANDBOX_URL/);
});
test("real RLS check cannot run without two distinct auth sessions and two seeded assignments",()=>{
 for(const altered of [
  {GARCILOGA_TEST_JWT_ALPHA:""},{GARCILOGA_TEST_JWT_BETA:"fake-alpha"},
  {GARCILOGA_TEST_ASSIGNMENT_BETA:"no-real-uuid"},
  {GARCILOGA_TEST_ASSIGNMENT_ALPHA:valid.GARCILOGA_TEST_ASSIGNMENT_BETA}
 ])assert.throws(()=>validateIsolatedTenantEnv({...valid,...altered}));
});
test("sandbox real check is read-only and explicitly cannot certify CRUD or reset approvals",()=>{
 const src=readFileSync(new URL("../scripts/garciloga-real-tenant-readonly-check.mjs",import.meta.url),"utf8");
 assert.match(src,/read-only Auth\/RLS acceptance/i);
 for(const method of [".insert(", ".upsert(", ".update(", ".delete(", ".rpc("]){
   assert.equal(src.includes(method),false,"Unexpected unsafe DB operation: "+method);
 }
 assert.match(src,/writeChecks:false/);
 assert.match(src,/revocationChecks:false/);
 assert.match(src,/serverMutationChecks:false/);
});
