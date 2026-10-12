/** D06: quote-only annual pricing sensitivity. No Stripe API, no publishing. */
export type AnnualCostAssumptions = {
 monthlyPlanPriceMxn:number;
 annualInfrastructurePerSeatMxn:number;
 annualSupportPerSeatMxn:number;
 annualAssessmentsPerSeat:number;
 costPerAssessmentMxn:number;
 fixedPaymentCostAnnualMxn:number;
 variablePaymentFeeRate:number; // decimal 0..1
 desiredContributionMarginRate:number; // decimal 0..1
};
export function previewUnapprovedAnnualPrice(input:AnnualCostAssumptions){
 const x=Object.values(input);
 if(x.some(n=>typeof n!=="number"||!Number.isFinite(n)||n<0)||
 !Number.isInteger(input.annualAssessmentsPerSeat)||
 input.variablePaymentFeeRate>=1||input.desiredContributionMarginRate>=1||
 input.variablePaymentFeeRate+input.desiredContributionMarginRate>=1)
  throw new RangeError("invalid_annual_cost_assumptions");
 const totalCost=input.annualInfrastructurePerSeatMxn+input.annualSupportPerSeatMxn+
 input.annualAssessmentsPerSeat*input.costPerAssessmentMxn+input.fixedPaymentCostAnnualMxn;
 const exactFloor=totalCost/(1-input.variablePaymentFeeRate-input.desiredContributionMarginRate);
 const monthlyBaseline=input.monthlyPlanPriceMxn*12;
 const maxDiscount=monthlyBaseline>0?Math.max(0,1-exactFloor/monthlyBaseline):0;
 const economicallyViable=monthlyBaseline>0 && exactFloor<=monthlyBaseline;
 return {proposalOnly:true,approved:false,stripeChanges:false,stripeMode:"none" as const,
  taxAndCfdiReviewed:false,priceFloorMxn:Math.ceil(exactFloor*100)/100,
  twelveMonthReferenceMxn:Math.round(monthlyBaseline*100)/100,
  affordableDiscountPercent:economicallyViable?Math.floor(maxDiscount*10000)/100:0,
  monthlyReferenceCanCoverRequiredFloor:economicallyViable,
  unviableUnderAssumptions:!economicallyViable,
  costsIncludeEvaluations:true,requiresHumanCommercialAndFiscalReview:true};
}
