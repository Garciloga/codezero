/**
 * D03 + D04: pure, private, synthetic previews only.
 * NO persistence, network, Auth, entitlements, enrollment or production writes.
 */
export type CareerObservation = {
 route: "customer_success"|"onboarding"|"technical_support"|"project_management";
 dimension: "planning"|"communication"|"diagnosis"|"documentation"|"prioritization";
 evidenceId: string; // sandbox identifiers only
 voluntary: boolean;
};
export function previewPrivateCareerGuidance(optIn:boolean, observations: CareerObservation[]){
 if(!optIn) return {state:"opted_out" as const, private:true, managerVisible:false, routes:[]};
 const distinct=new Set<string>();
 const counts=new Map<string,number>();
 const explanations=new Map<string,string[]>();
 const allowedRoutes=new Set(["customer_success","onboarding","technical_support","project_management"]);
 const allowedDimensions=new Set(["planning","communication","diagnosis","documentation","prioritization"]);
 for(const item of observations){
  if(!item||!allowedRoutes.has(item.route)||!allowedDimensions.has(item.dimension)||item.voluntary!==true)continue;
  if(!/^SYN-[A-Za-z0-9-]{1,64}$/.test(item.evidenceId))continue;
  if(distinct.has(item.evidenceId))continue;
  distinct.add(item.evidenceId);
  counts.set(item.route,(counts.get(item.route)||0)+1);
  explanations.set(item.route,[...(explanations.get(item.route)||[]),item.dimension]);
 }
 const routes=[...counts].filter(([,n])=>n>=2).map(([route,n])=>({
  route,evidenceCount:n,observedDimensions:[...new Set(explanations.get(route)||[])].sort(),
  interpretation:"Exploración educativa voluntaria, no evaluación de aptitud ni selección laboral"
 })).sort((a,b)=>b.evidenceCount-a.evidenceCount||a.route.localeCompare(b.route));
 return {state:"private_preview" as const,private:true,managerVisible:false,routes};
}
export type SyntheticAssignmentInput={
 source:"synthetic_fixture";
 organisationId:string;teamId:string;course:string;
 competency:string;emphasis:"base"|"focused"|"intensive";
};
const allowedDraftCourses=new Set(["grc_advanced","onboarding_30_60_90","customer_success","technical_support"]);
const allowedCompetencies=new Set(["planning","communication","diagnosis","documentation","prioritization"]);
export function previewSyntheticTeamAssignment(input:SyntheticAssignmentInput){
 if(input?.source!=="synthetic_fixture")return {allowed:false,reason:"synthetic_only"};
 if(!/^SYN-ORG-[A-Za-z0-9-]+$/.test(input.organisationId)||!/^SYN-TEAM-[A-Za-z0-9-]+$/.test(input.teamId))
  return {allowed:false,reason:"no_real_organization_or_team_data"};
 if(!allowedDraftCourses.has(input.course)||!allowedCompetencies.has(input.competency)||
  !["base","focused","intensive"].includes(input.emphasis))return {allowed:false,reason:"invalid_template"};
 return {allowed:true,reason:"draft_preview_only",private:true,
  dataSource:"synthetic_fixture",course:input.course,competency:input.competency,emphasis:input.emphasis,
  enrollmentCreated:false,progressWritten:false,accessGranted:false};
}
export const SYNTHETIC_ASSIGNMENT_TEMPLATES=[
 {source:"synthetic_fixture",organisationId:"SYN-ORG-FARO",teamId:"SYN-TEAM-SUPPORT",course:"technical_support",competency:"diagnosis",emphasis:"intensive"},
 {source:"synthetic_fixture",organisationId:"SYN-ORG-FARO",teamId:"SYN-TEAM-CS",course:"customer_success",competency:"communication",emphasis:"focused"},
 {source:"synthetic_fixture",organisationId:"SYN-ORG-ACME",teamId:"SYN-TEAM-OPS",course:"onboarding_30_60_90",competency:"planning",emphasis:"base"}
] as const;
