import test from "node:test";
import assert from "node:assert/strict";
import { crmText, crmUuid, crmEnum, crmAmountCents, crmDate, crmEmail, crmCommercialSignals, CRM_STAGES, CRM_OPPORTUNITY_TYPES, CRM_PLAN_STATES, crmPercent, crmCanRead, crmCanWrite, crmAccountAlerts, crmOnboardingProgress, CRM_LEAD_STATES, CRM_MILESTONE_CODES, CRM_MILESTONE_STATES } from "../lib/crm/domain.ts";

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

test("Lead state cannot be forged as converted through a normal edit", () => {
  assert.equal(crmEnum("qualified",CRM_LEAD_STATES,"lead"),"qualified");
  assert.throws(()=>crmEnum("converted",CRM_LEAD_STATES,"lead"));
  assert.equal(crmEnum("go_live",CRM_MILESTONE_CODES,"hito"),"go_live");
  assert.equal(crmEnum("in_progress",CRM_MILESTONE_STATES,"estado"),"in_progress");
  assert.throws(()=>crmEnum("deleted",CRM_MILESTONE_STATES,"estado"));
});
test("Onboarding progress comes from completed real milestones", () => {
  assert.equal(crmOnboardingProgress([]),null);
  assert.equal(crmOnboardingProgress(["pending","in_progress"]),0);
  assert.equal(crmOnboardingProgress(["done","done","pending","pending"]),50);
  assert.equal(crmOnboardingProgress(["done","done","done"]),100);
});
test("Alerts are date-bounded and never create fictitious tasks", () => {
  const today="2026-10-16";
  assert.deepEqual(crmAccountAlerts({hasActiveRenewalOpportunity:false,overdueOpenTasks:0},today),[]);
  assert.deepEqual(crmAccountAlerts({hasActiveRenewalOpportunity:false,overdueOpenTasks:2,renewalOn:"2026-11-01",lastInteractionAt:"2026-08-01T00:00:00Z"},today),["tasks_overdue","renewal_attention","stale_relationship"]);
  assert.deepEqual(crmAccountAlerts({hasActiveRenewalOpportunity:true,overdueOpenTasks:0,renewalOn:"2026-11-01",lastInteractionAt:"2026-10-15T12:00:00Z"},today),[]);
  assert.deepEqual(crmAccountAlerts({hasActiveRenewalOpportunity:false,overdueOpenTasks:0,renewalOn:"2027-01-01"},today),[]);
});

test("Malformed or future-dated activity never fabricates a healthy commercial signal",()=>{
  const today="2026-10-16";
  const input={overdueOpenTasks:0,hasActiveRenewalOpportunity:false};
  for(const at of ["not-a-date","2026-10-17T00:00:00Z","2027-12-01T00:00:00Z"]) {
    assert.deepEqual(crmCommercialSignals({...input,lastInteractionAt:at},today),{
      score:null,risk:"unknown",reasons:["No hay señales comerciales suficientes"]
    });
  }
  assert.equal(crmCommercialSignals({...input,lastInteractionAt:"2026-10-16T19:00:00Z"},today).score,100);
  assert.equal(crmCommercialSignals({...input,lastInteractionAt:"2026-10-15T23:00:00Z"},today).score,100);
});
test("Invalid task counts fail closed instead of appearing healthy",()=>{
  const base={renewalOn:"2026-12-01",hasActiveRenewalOpportunity:false};
  for (const count of [NaN,Infinity,-1,0.5]) {
    const actual=crmCommercialSignals({...base,overdueOpenTasks:count},"2026-10-16");
    assert.equal(actual.score,null);
    assert.equal(actual.risk,"unknown");
  }
});

test("distant or malformed renewals cannot manufacture a perfect commercial signal",()=>{
  const base={overdueOpenTasks:0,hasActiveRenewalOpportunity:false};
  const today="2026-10-16";
  for (const renewalOn of ["2026-12-01","2027-09-01","invalid-date","2026-02-30"]) {
    assert.deepEqual(crmCommercialSignals({...base,renewalOn},today),{
      score:null,risk:"unknown",reasons:["No hay señales comerciales suficientes"]
    });
  }
  assert.equal(crmCommercialSignals({...base,renewalOn:"2026-11-01"},today).score,80);
  assert.equal(crmCommercialSignals({...base,renewalOn:"2026-11-01",hasActiveRenewalOpportunity:true},today).score,100);
});

test("invalid renewal cannot cause customer-health rendering to throw when other signals exist",()=>{
  const score=crmCommercialSignals({
    lastInteractionAt:"2026-10-14T12:00:00Z",overdueOpenTasks:1,
    renewalOn:"not-a-date",hasActiveRenewalOpportunity:false,
  },"2026-10-16");
  assert.equal(score.score,90);
  assert.deepEqual(score.reasons,["1 tareas vencidas abiertas"]);
});

test("CRM alerts survive malformed renewal evidence without losing valid task signals",()=>{
  const today="2026-10-16";
  const base={hasActiveRenewalOpportunity:false,overdueOpenTasks:2,lastInteractionAt:"2026-08-01T00:00:00Z"};
  for(const invalid of ["malformed","2026-02-30","2026-99-99"]) {
    assert.deepEqual(crmAccountAlerts({...base,renewalOn:invalid},today),[
      "tasks_overdue","stale_relationship"
    ]);
  }
  assert.deepEqual(crmAccountAlerts({...base,renewalOn:"2026-10-25"},today),[
    "tasks_overdue","renewal_attention","stale_relationship"
  ]);
});

test("CRM alert classifier does not treat invalid task counts as overdue tasks",()=>{
  const today="2026-10-16";
  for(const overdueOpenTasks of [0.5,-1,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]) {
    assert.deepEqual(crmAccountAlerts({
      hasActiveRenewalOpportunity:false,overdueOpenTasks
    },today),[]);
  }
});
