import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("Mobile evidence uses existing private authenticated support pipeline, not public URLs",()=>{
 const form=read("app/mobile/mobile-support-evidence.tsx");
 const page=read("app/mobile/page.tsx");
 const route=read("app/api/support/tickets/route.ts");
 assert.match(page,/supportRequestId=\{randomUUID\(\)\}/);
 assert.match(form,/action="\/api\/support\/tickets" method="post" encType="multipart\/form-data"/);
 for(const name of ["request_id","subject","description","evidence","category","affected_module"])
  assert.match(form,new RegExp('name="'+name+'"'));
 assert.match(form,/capture="environment"/);
 assert.match(form,/f\.size>2\*1024\*1024/);
 assert.match(form,/No se enviará este archivo/);
 assert.match(form,/evidencia de"\)\}\{" "\}<strong>\{t\("soporte"\)\}<\/strong>/);
 assert.match(route,/isTrustedBrowserRequest\(req\)/);
 assert.match(route,/await supabase\.auth\.getUser\(\)/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/normalizeSupportEvidence/);
 assert.match(route,/stage_private_ticket_evidence/);
 assert.match(route,/mutate_support_ticket/);
 assert.doesNotMatch(form,/createAdminSupabase|service_role|storage\.from/);
});
