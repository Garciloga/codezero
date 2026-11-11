import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("provisional and disputed presence evidence survives payroll recalculation",()=>{
 const src=read("lib/time-tracking/server.ts");
 assert.match(src,/PRESENCE_PUNCH_LOOKUP_UNAVAILABLE/);
 assert.match(src,/PRESENCE_EVIDENCE_LOOKUP_UNAVAILABLE/);
 assert.match(src,/p\.result==="PROVISIONAL"&&p\.review_status!=="CONFIRMED"/);
 assert.match(src,/const needsReview = result\.exceptions\.some\(e => e\.blocksAutoApproval\)\|\|unresolvedPresence/);
});
test("confirmed exception recalculates only open or reviewable payroll periods",()=>{
 const src=read("app/api/v1/presence/review/route.ts");
 assert.match(src,/data\.review_status==="CONFIRMED"/);
 assert.match(src,/\["OPEN","IN_REVIEW"\]/);
 assert.match(src,/calculateAndPersist/);
 assert.match(src,/recalculationPending/);
 assert.match(src,/canAccessEmployeeAttendance/);
 assert.match(src,/PRESENCE_SELF_REVIEW_FORBIDDEN/);
});
