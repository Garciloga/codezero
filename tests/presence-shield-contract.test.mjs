import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {presenceQrMatrix} from "../lib/time-tracking/presence-qr.ts";

const source=(name)=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
test("Presence QR produces a stable local version-3 symbol for a short-lived office URL",()=>{
 const m=presenceQrMatrix("https://garciloga.com/p/p1_D9XG3K5RY1YTGHW5");
 assert.equal(m.length,29);
 assert.ok(m.every(x=>x.length===29));
 assert.equal(m[0][0],true);
 assert.equal(m[1][1],false);
 assert.equal(m[3][3],true);
 assert.equal(createHash("sha256").update(JSON.stringify(m)).digest("hex"),
 "5f8441582e4165da1937bfe8d6a022df47f19a60f9c4722713ace0bf6907d38b");
});
test("QR generator refuses URL over the single-block capacity",()=>{
 assert.throws(()=>presenceQrMatrix("https://garciloga.com/p/"+"A".repeat(65)),/QR_TEXT_TOO_LONG/);
});
test("Clock In is presence verified only after online GPS plus unexpired QR",()=>{
 const t=source("app/api/v1/punches/route.ts");
 assert.match(t,/PRESENCE_QR_REQUIRED/);
 assert.match(t,/PRESENCE_GPS_INACCURATE/);
 assert.match(t,/PRESENCE_OUTSIDE_OFFICE/);
 assert.match(t,/\.gt\("expires_at"/);
 assert.match(t,/PENDING_REVIEW/);
 assert.match(t,/presenceReviewPending/);
});
test("QR is issued only to an owner/admin and never stored in plaintext",()=>{
 const t=source("app/api/v1/presence/display/route.ts");
 assert.match(t,/need:"admin"/);
 assert.match(t,/randomBytes\(12\)/);
 assert.match(t,/createHash\("sha256"\)/);
 assert.doesNotMatch(t,/\.insert\(\{[^}]*token[,}]/);
});
test("Calculated timecards cannot skip pending or rejected presence evidence",()=>{
 const server=source("lib/time-tracking/server.ts");
 assert.match(server,/PRESENCE_REVIEW_GUARD_UNAVAILABLE/);
 assert.match(server,/\.in\("status",\["PENDING_REVIEW","REJECTED"\]\)/);
 const review=source("app/api/v1/presence/review/route.ts");
 assert.match(review,/calculateAndPersist/);
 assert.match(review,/recalculationPending/);
});
test("Employee offline Queue does not preserve expired QR secrets",()=>{
 const t=source("app/asistencia/checada.tsx");
 assert.match(t,/delete p\.presenceCode/);
 assert.match(t,/presenceReviewPending/);
});
test("Presence review keeps irreversible audit and rejects self approval",()=>{
 const sql=source("supabase/migrations/20261111100000_garciloga_presence_shield.sql");
 const guard=source("supabase/migrations/20261111101000_presence_shield_review_scope_guard.sql");
 assert.match(sql,/PRESENCE_AUDIT_IMMUTABLE/);
 assert.match(sql,/PRESENCE_SELF_REVIEW_FORBIDDEN/);
 assert.match(guard,/reviewer_role is null/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/grant execute on function public\.tt_presence_review_decide[\s\S]*to service_role/);
});
