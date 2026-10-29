import {generateReport} from '../../lib/business-intelligence/engine.mjs';
export const ORBIT_BI_ORG='00000000-0000-4000-8000-000000000001';
/** Synthetic QA fixture only; never imported into a product route or source. */
export function orbitBIFixture(transform=rows=>rows){
 const rows=[];
 for(const day of ['2026-10-01','2026-10-02','2026-10-03','2026-10-04']){
  for(const [metric,value] of Object.entries({daily_active_users:10,registered_users:20,activity_events:day<'2026-10-03'?5:10,active_employees:15}))
   rows.push({organization_id:ORBIT_BI_ORG,segment:'org_total',day,metric,value});
 }
 return generateReport(transform(rows),{organizationId:ORBIT_BI_ORG,from:'2026-10-03',to:'2026-10-04',source:'live'});
}
