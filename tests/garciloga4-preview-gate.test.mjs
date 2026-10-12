import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../app/internal/faro-lab-preview/page.tsx",import.meta.url),"utf8");
test("Faro preview is owner-only, always OFF by default and not indexed",()=>{
 assert.match(src,/GARCILOGA_FARO_INTERNAL_PREVIEW/);
 assert.match(src,/process\.env\.GARCILOGA_FARO_INTERNAL_PREVIEW!=="1"\)notFound\(\)/);
 assert.match(src,/session\.profile\.role!=="owner"\)notFound\(\)/);
 assert.match(src,/index:false,follow:false/);
 assert.ok(src.indexOf("notFound();")<src.indexOf("await workspaceUser()"));
});
test("Faro preview has no writes, API key access, checkout, public exports or live Stripe",()=>{
 for(const prohibited of ["createAdminSupabase","stripe.","fetch(","service_role",
  "NEXT_PUBLIC_","supabase.from(","SUPABASE_SECRET_KEY",
  "sendEmail","insert(","update(","delete(","POST("]){
  assert.ok(!src.includes(prohibited),"unexpected capability: "+prohibited);
 }
 assert.match(src,/datos son completamente/);
});

test("Only the OFF-by-default owner preview is warned for unfinished translations",async()=>{
 const {translationGate}=await import("../scripts/localization-flag-policy.mjs");
 assert.equal(translationGate("app/internal/faro-lab-preview/page.tsx"),"warning");
 assert.equal(translationGate("app/(public)/faro-lab-preview/page.tsx"),"error");
 assert.equal(translationGate("app/learn/faro-lab-preview/page.tsx"),"error");
});
