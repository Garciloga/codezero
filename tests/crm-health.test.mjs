import test from "node:test";
import assert from "node:assert/strict";
import { crmHealthScore, crmFreshEvidence } from "../lib/crm/health.ts";
import { crmRating, crmEvidenceNote, crmObservedOn } from "../lib/crm/domain.ts";

const today="2026-10-16";
const base={overdueOpenTasks:0,hasActiveRenewalOpportunity:false};

test("customer evidence enforces rating and recorded-date constraints",()=>{
  assert.equal(crmRating("0"),0);
  assert.equal(crmRating("10"),10);
  assert.throws(()=>crmRating("11"));
  assert.throws(()=>crmRating("8.5"));
  assert.throws(()=>crmEvidenceNote("no"));
  assert.equal(crmObservedOn("2026-10-15",today),"2026-10-15");
  assert.throws(()=>crmObservedOn("2026-10-17",today));
});
test("health is unknown without direct current evidence, not fabricated 100",()=>{
  const h=crmHealthScore({...base,renewalOn:"2026-12-01",completedMilestones:4,totalMilestones:4},today);
  assert.equal(h.coveragePercent,20);
  assert.equal(h.score,null);
  assert.equal(h.risk,"unknown");
});
test("fresh customer observation gives weighted auditable health",()=>{
  const h=crmHealthScore({
    ...base,renewalOn:"2026-12-01",overdueOpenTasks:1,
    adoptionPercent:80,adoptionObservedOn:"2026-10-15",
    feedbackRating:8,feedbackObservedOn:"2026-10-14",
    completedMilestones:2,totalMilestones:4,
  },today);
  // Commercial: 90, adoption:80, onboarding:50, customer:80
  // (90*35+80*30+50*20+80*15)/100 = 77.5 -> 78.
  assert.equal(h.coveragePercent,100);
  assert.equal(h.score,78);
  assert.equal(h.risk,"low");
});
test("expired/future observations do not inflate the score",()=>{
  assert.equal(crmFreshEvidence(100,"2026-07-17",today),null);
  assert.equal(crmFreshEvidence(100,"2026-10-17",today),null);
  assert.equal(crmFreshEvidence(100,"2026-07-18",today),100);
  assert.equal(crmFreshEvidence(101,"2026-10-15",today),null);
  const h=crmHealthScore({
    ...base,renewalOn:"2026-12-01",adoptionPercent:100,adoptionObservedOn:"2026-05-01",
    feedbackRating:10,feedbackObservedOn:"2026-01-01",
  },today);
  assert.equal(h.score,null);
  assert.equal(h.coveragePercent,0);
});
test("two observed components can pass minimum coverage only with direct evidence",()=>{
  const h=crmHealthScore({
    ...base,adoptionPercent:65,adoptionObservedOn:today,
    completedMilestones:1,totalMilestones:2,
  },today);
  assert.equal(h.coveragePercent,50);
  assert.equal(h.score,59);
  assert.equal(h.risk,"medium");
  assert.deepEqual(h.components.map(c=>c.name),["commercial","adoption","onboarding","customer_feedback"]);
});

test("health scoring never treats invalid commercial activity as full coverage",()=>{
  const bad={...base,lastInteractionAt:"broken-date",adoptionPercent:80,
    adoptionObservedOn:today};
  const score=crmHealthScore(bad,today);
  assert.equal(score.coveragePercent,30);
  assert.equal(score.score,null);
  assert.equal(score.components[0].score,null);
  assert.equal(score.components[1].score,80);
  const future=crmHealthScore({...bad,lastInteractionAt:"2027-01-01T00:00:00Z"},today);
  assert.equal(future.score,null);
  assert.equal(future.coveragePercent,30);
});

test("distant renewal alone cannot boost composite-health coverage to 35 percent",()=>{
  const h=crmHealthScore({
    ...base,renewalOn:"2027-01-15",adoptionPercent:85,
    adoptionObservedOn:today
  },today);
  assert.equal(h.components[0].score,null);
  assert.equal(h.coveragePercent,30);
  assert.equal(h.score,null);
  assert.equal(h.risk,"unknown");
});
test("invalid renewal input remains unknown when no direct commercial signals exist",()=>{
  const h=crmHealthScore({
    ...base,renewalOn:"2030-13-66",feedbackRating:9,
    feedbackObservedOn:today
  },today);
  assert.equal(h.components[0].score,null);
  assert.equal(h.coveragePercent,15);
  assert.equal(h.score,null);
});
