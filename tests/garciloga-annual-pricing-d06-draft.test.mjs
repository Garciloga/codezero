import test from "node:test";
import assert from "node:assert/strict";
import {previewUnapprovedAnnualPrice} from "../lib/garciloga-annual-pricing-d06-draft.ts";
const base={monthlyPlanPriceMxn:249,annualInfrastructurePerSeatMxn:300,annualSupportPerSeatMxn:200,
 annualAssessmentsPerSeat:24,costPerAssessmentMxn:5,fixedPaymentCostAnnualMxn:30,
 variablePaymentFeeRate:0.04,desiredContributionMarginRate:0.35};
test("D06: annual proposal is only a cost simulation, never a live price",()=>{
 const r=previewUnapprovedAnnualPrice(base);
 assert.equal(r.approved,false);assert.equal(r.stripeChanges,false);
 assert.equal(r.taxAndCfdiReviewed,false);assert.equal(r.proposalOnly,true);
 assert.equal(r.twelveMonthReferenceMxn,249*12);
 assert.ok(r.priceFloorMxn>0);
});
test("D06: evaluation costs increase required minimum price",()=>{
 assert.ok(previewUnapprovedAnnualPrice({...base,annualAssessmentsPerSeat:48}).priceFloorMxn>
 previewUnapprovedAnnualPrice(base).priceFloorMxn);
});
test("D06: invalid fees or budget assumptions fail closed",()=>{
 for(const change of [{variablePaymentFeeRate:0.7,desiredContributionMarginRate:0.35},
  {costPerAssessmentMxn:-5},{annualAssessmentsPerSeat:NaN}])
 assert.throws(()=>previewUnapprovedAnnualPrice({...base,...change}),RangeError);
});

test("D06: financially impossible annual offers are flagged and never activated",()=>{
 const r=previewUnapprovedAnnualPrice({...base,monthlyPlanPriceMxn:10,annualInfrastructurePerSeatMxn:1000});
 assert.equal(r.monthlyReferenceCanCoverRequiredFloor,false);
 assert.equal(r.unviableUnderAssumptions,true);
 assert.equal(r.affordableDiscountPercent,0);
 assert.equal(r.stripeMode,"none");
 assert.equal(r.stripeChanges,false);
 assert.equal(r.approved,false);
});
test("D06: assessments must be an integer count; all prices remain unapproved",()=>{
 assert.throws(()=>previewUnapprovedAnnualPrice({...base,annualAssessmentsPerSeat:2.5}),RangeError);
 const r=previewUnapprovedAnnualPrice(base);
 assert.equal(r.monthlyReferenceCanCoverRequiredFloor,true);
 assert.equal(r.unviableUnderAssumptions,false);
 assert.equal(r.proposalOnly,true);
});
