/**
 * Q02/Q04/Q15/Q17/Q18 — offline pilot contracts. Synthetic data only.
 * NO endpoint, database writes, email dispatch, Stripe calls, fiscal or
 * employment advice. Everything stays draft and OFF in production.
 */
export type ReleaseModule={
 id:string;buildPassed:boolean;securityPassed:boolean;browsersPassed:boolean;
 humanQaPassed:boolean;isolatedDataQaPassed:boolean;enabledInProduction:boolean;
};
export function selectVerifiedReleaseModules(items:readonly ReleaseModule[]){
 const ids=new Set<string>();
 const ready:string[]=[],held:{id:string;reason:string}[]=[];
 for(const m of items){
  if(!/^[a-z0-9_-]{3,100}$/.test(m.id)||ids.has(m.id))throw Error("INVALID_RELEASE_MANIFEST");
  ids.add(m.id);
  const criteria=[m.buildPassed,m.securityPassed,m.browsersPassed,m.humanQaPassed,m.isolatedDataQaPassed];
  if(m.enabledInProduction)throw Error("RELEASE_FLAG_MUST_REMAIN_OFF_DURING_DRAFT");
  if(criteria.some(x=>typeof x!=="boolean"))throw Error("UNVERIFIED_QA_STATE");
  if(criteria.every(Boolean))ready.push(m.id);
  else held.push({id:m.id,reason:"qa_or_security_incomplete"});
 }
 return {ready,held,requiresOwnerApproval:true as const,deployed:false as const};
}
export type SyntheticPilotEvidence={
 runId:string;completedStages:number;totalStages:number;
 deniedAccessChecks:number;securityChecks:number;
 evidenceReviewed:number;evidenceSubmitted:number;
 feedbackCount:number;feedbackScoreTotal:number;
};
export function summarizeSyntheticPilot(input:readonly SyntheticPilotEvidence[]){
 if(input.length>1000)throw Error("PILOT_SAMPLE_TOO_LARGE");
 const ids=new Set<string>(),out={runs:input.length,completedRuns:0,
  successfulSecurityChecks:0,securityCheckCount:0,evidenceReviewed:0,
  evidenceSubmitted:0,feedbackCount:0,meanFeedback:null as number|null};
 let totalScore=0;
 for(const row of input){
  if(!row.runId||ids.has(row.runId))throw Error("INVALID_PILOT_RUN");
  ids.add(row.runId);
  for(const key of ["completedStages","totalStages","deniedAccessChecks","securityChecks",
     "evidenceReviewed","evidenceSubmitted","feedbackCount","feedbackScoreTotal"] as const){
    if(!Number.isSafeInteger(row[key])||row[key]<0)throw Error("INVALID_PILOT_METRIC");
  }
  if(row.totalStages!==6||row.completedStages>6||row.deniedAccessChecks>row.securityChecks
    ||row.evidenceReviewed>row.evidenceSubmitted
    ||row.feedbackScoreTotal<row.feedbackCount||row.feedbackScoreTotal>5*row.feedbackCount)
    throw Error("INVALID_PILOT_METRIC");
  if(row.completedStages===6)out.completedRuns++;
  out.successfulSecurityChecks+=row.deniedAccessChecks;
  out.securityCheckCount+=row.securityChecks;
  out.evidenceReviewed+=row.evidenceReviewed;
  out.evidenceSubmitted+=row.evidenceSubmitted;
  out.feedbackCount+=row.feedbackCount;
  totalScore+=row.feedbackScoreTotal;
 }
 out.meanFeedback=out.feedbackCount?totalScore/out.feedbackCount:null;
 return {...out,diagnosticOnly:true as const,noPersonalProfiles:true as const};
}
export type TemplateKey="saas"|"fintech"|"logistics"|"retail"|"hr_software";
export const SYNTHETIC_COMPANY_TEMPLATES:Readonly<Record<TemplateKey,{
 sector:string;supportVolume:number;onboardingBacklog:number;hasRealCustomerData:false;
}>>={
 saas:{sector:"B2B SaaS",supportVolume:240,onboardingBacklog:9,hasRealCustomerData:false},
 fintech:{sector:"fintech ficticio",supportVolume:315,onboardingBacklog:15,hasRealCustomerData:false},
 logistics:{sector:"logística ficticia",supportVolume:420,onboardingBacklog:11,hasRealCustomerData:false},
 retail:{sector:"retail ficticio",supportVolume:380,onboardingBacklog:12,hasRealCustomerData:false},
 hr_software:{sector:"software RR. HH. ficticio",supportVolume:270,onboardingBacklog:10,hasRealCustomerData:false}
};
export function syntheticCompanyTemplate(key:TemplateKey){
 if(!Object.hasOwn(SYNTHETIC_COMPANY_TEMPLATES,key))throw Error("UNKNOWN_DEMO_TEMPLATE");
 return {...SYNTHETIC_COMPANY_TEMPLATES[key],key,synthetic:true as const};
}
export type InternalTicket={
 issueKey:string;category:"technical"|"academic"|"accessibility"|"privacy"|"billing_test";
 severity:"low"|"medium"|"high"|"critical";
 status:"draft_open";containsRealCustomerData:false;
 source:"internal_test";createdByRole:"qa"|"owner";
};
export function draftInternalTicket(input:Omit<InternalTicket,"status"|"containsRealCustomerData"|"source">):InternalTicket{
 if(!/^[A-Za-z0-9_-]{8,80}$/.test(input.issueKey)
    ||!["technical","academic","accessibility","privacy","billing_test"].includes(input.category)
    ||!["low","medium","high","critical"].includes(input.severity)
    ||!["qa","owner"].includes(input.createdByRole))throw Error("INVALID_INCIDENT_TEMPLATE");
 return {...input,status:"draft_open",containsRealCustomerData:false,source:"internal_test"};
}
export function projectSyntheticOperatingMargin(input:{
 expectedRevenueCents:number;
 fixedOperatingCostsCents:number;
 variableCostsCents:number;
 processingFeesCents:number;
}){
 for(const x of Object.values(input))if(!Number.isSafeInteger(x)||x<0)throw Error("INVALID_FINANCE_INPUT");
 const totalCosts=input.fixedOperatingCostsCents+input.variableCostsCents+input.processingFeesCents;
 if(!Number.isSafeInteger(totalCosts))throw Error("FINANCE_OVERFLOW");
 const contributionCents=input.expectedRevenueCents-totalCosts;
 if(!Number.isSafeInteger(contributionCents))throw Error("FINANCE_OVERFLOW");
 return {contributionCents,estimatedMarginPercent:input.expectedRevenueCents
  ?100*contributionCents/input.expectedRevenueCents:null,
  personalTaxCalculation:false as const,satOpinion:false as const,
  syntheticOnly:true as const,notAccountingAdvice:true as const};
}
