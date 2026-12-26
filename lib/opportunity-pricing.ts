export const OPPORTUNITY_MONTHLY_CENTS=6000;
export function opportunityPrice(plan:string){return plan==='pro'?4800:6000;}
export function opportunitiesIncluded(profile:{status?:string;role?:string;plan_name?:string}){
 return profile.status==='active'&&(['owner','admin'].includes(profile.role??'')||profile.plan_name==='enterprise');
}
