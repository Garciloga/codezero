import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const probes=JSON.parse(readFileSync(new URL("../docs/academy/garciloga4-A01-A09-calibration-probes.DRAFT.json",import.meta.url),"utf8"));
const academic=JSON.parse(readFileSync(new URL("../docs/academy/garciloga4-A01-A09-individual-review.DRAFT.json",import.meta.url),"utf8"));
test("A01-A09: all calibrations remain human-review-only and match existing role rubric drafts",()=>{
 assert.equal(probes.probes.length,9);
 assert.equal(probes.humanRubricsApproved,9);
 assert.equal(probes.public,false);
 assert.equal(academic.humanRubricsApproved,9);
 assert.equal(probes.certificatesIssued,false);
 const keys=academic.academicItems.map(x=>x.id);
 assert.deepEqual(probes.probes.map(x=>x.id),keys);
 for(const p of probes.probes){
  assert.equal(p.verdict,"PENDING");
  assert.equal(p.automaticApproval,false);
  assert.ok(p.adversarialExample.length>70);
  assert.ok(p.independentApproach.length>70);
  assert.ok(p.reviewerMustCheck.length>70);
  assert.ok(p.criticalFailure.length>50);
  assert.ok(p.limitation.length>65);
  assert.ok(p.workedCheck.length>70);
  assert.equal(p.reviewerInstructions.length,5);
  assert.ok(p.requiredVerdictFields.includes("caseVersion"));
  assert.ok(p.requiredVerdictFields.includes("reviewerId"));
 }
});
test("A08: recovery math is correct and explicitly constrained by missing commitments",()=>{
 const pm=probes.probes.find(p=>p.id==="A08");
 assert.match(pm.workedCheck,/153,000/);
 assert.match(pm.workedCheck,/27,000/);
 assert.match(pm.workedCheck,/3,000/);
 assert.match(pm.limitation,/no se puede/i);
});
