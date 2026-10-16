import test from "node:test";
import assert from "node:assert/strict";
import { crmText, crmUuid, crmEnum, crmAmountCents, crmDate, crmEmail, crmCommercialSignals, CRM_STAGES, CRM_OPPORTUNITY_TYPES, CRM_PLAN_STATES, crmPercent, crmCanRead, crmCanWrite } from "../lib/crm/domain.ts";

const orgA = "11111111-1111-4111-8111-111111111111";

test("CRM fields reject malformed IDs, bidi controls and out-of-range amounts", () => {
  assert.equal(crmUuid(orgA,"organización"),orgA);
  assert.throws(() => crmUuid("fake","organización"));
  assert.throws(() => crmText("a\u202etxt",120,"nombre"));
  assert.equal(crmText("  Águila  ",120,"nombre"),"Águila");
  assert.throws(() => crmAmountCents("-1"));
  assert.throws(() => crmAmountCents("1.999"));
  assert.throws(() => crmAmountCents("1000000000"));
  assert.equal(crmAmountCents("230.5"),23050);
  assert.equal(crmAmountCents("0"),0);
  assert.equal(crmEmail("User@Example.com"),"user@example.com");
});

test("CRM stages and dates accept only declared values", () => {
  assert.equal(crmEnum("won",CRM_STAGES,"etapa"),"won");
  assert.throws(() => crmEnum("refund",CRM_STAGES,"etapa"));
  assert.equal(crmDate("2026-02-28","fecha"),"2026-02-28");
  assert.throws(() => crmDate("2026-02-30","fecha"));
  assert.equal(crmDate("","fecha"),null);
});

test("Commercial score is unknown when no observable signals exist", () => {
  assert.deepEqual(crmCommercialSignals({overdueOpenTasks:0,hasActiveRenewalOpportunity:false},"2026-10-16"),{
    score:null,risk:"unknown",reasons:["No hay señales comerciales suficientes"]
  });
});

test("Commercial risk is reproducible from activity, open tasks and renewal", () => {
  const s = crmCommercialSignals({lastInteractionAt:"2026-07-01T12:00:00Z",overdueOpenTasks:6,renewalOn:"2026-10-25",hasActiveRenewalOpportunity:false},"2026-10-16");
  assert.equal(s.score,5);
  assert.equal(s.risk,"high");
  assert.equal(s.reasons.length,3);
  const withPipeline = crmCommercialSignals({lastInteractionAt:"2026-10-14T12:00:00Z",overdueOpenTasks:0,renewalOn:"2026-10-25",hasActiveRenewalOpportunity:true},"2026-10-16");
  assert.equal(withPipeline.score,100);
  assert.equal(withPipeline.risk,"low");
});

test("Success plan completion and renewal classifications have bounded inputs", () => {
  assert.equal(crmPercent("100"),100);
  assert.equal(crmPercent("0"),0);
  assert.throws(()=>crmPercent("101"));
  assert.throws(()=>crmPercent("20.5"));
  assert.equal(crmEnum("renewal",CRM_OPPORTUNITY_TYPES,"tipo"),"renewal");
  assert.equal(crmEnum("completed",CRM_PLAN_STATES,"estado"),"completed");
  assert.throws(()=>crmEnum("cancelled",CRM_PLAN_STATES,"estado"));
});

test("CRM role separation never gives supervisors write access", () => {
  for (const role of ["owner","admin","manager"]) {
    assert.equal(crmCanRead(role), true);
    assert.equal(crmCanWrite(role), true);
  }
  assert.equal(crmCanRead("supervisor"), true);
  assert.equal(crmCanWrite("supervisor"), false);
  assert.equal(crmCanRead("learner"), false);
  assert.equal(crmCanWrite("learner"), false);
  assert.equal(crmCanWrite(null), false);
  assert.throws(()=>crmText("X",160,"cuenta"));
});
