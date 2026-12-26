import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=file=>readFileSync(file,"utf8");

test("Mobile support image uses the existing authenticated, rate-limited private ticket endpoint",()=>{
 const component=read("app/mobile/mobile-support-evidence.tsx");
 const server=read("app/api/support/tickets/route.ts");
 const page=read("app/mobile/page.tsx");
 assert.match(component,/action="\/api\/support\/tickets"/);
 assert.match(component,/method="post"/);
 assert.match(component,/encType="multipart\/form-data"/);
 assert.match(component,/name="request_id" value=\{requestId\}/);
 assert.match(page,/supportRequestId=\{randomUUID\(\)\}/);
 assert.match(component,/name="affected_module" value="android"/);
 assert.match(component,/name="category" value="tecnico"/);
 assert.match(server,/isTrustedBrowserRequest\(req\)/);
 assert.match(server,/supabase\.auth\.getUser\(\)/);
 assert.match(server,/consumeRateLimit/);
 assert.match(server,/normalizeSupportEvidence/);
 assert.match(server,/stage_private_ticket_evidence/);
});
test("Mobile camera uploads are limited and do not masquerade as academic accreditation",()=>{
 const component=read("app/mobile/mobile-support-evidence.tsx");
 assert.match(component,/f\.size>2\*1024\*1024/);
 assert.match(component,/image\/jpeg/);
 assert.match(component,/image\/png/);
 assert.match(component,/image\/webp/);
 assert.match(component,/capture="environment"/);
 assert.match(component,/Esta captura es evidencia de/);
 assert.match(component,/no entrega académica ni calificación/);
 assert.doesNotMatch(component,/createAdminSupabase|service_role|gradeTrainingDecisions/);
});
