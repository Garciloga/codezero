import 'server-only';
import {accountNavigation} from './organization-server';
import {loadHomeInsights} from './home-insights-server';
import {dashboardAvailability} from './dashboard-availability';
import {OrbitReportError} from './orbit-report';
import type {parseOrbitAnalyticsQuery} from './orbit-analytics-view';
/** GET-only personal export; no service-role client, raw histories, colleague records, or caller IDs. */
export async function readOwnOrbitReport(filters:ReturnType<typeof parseOrbitAnalyticsQuery>){
 const account=await accountNavigation();
 if(!account)throw new OrbitReportError(401);
 if(account.profile?.status!=='active'||filters.company)throw new OrbitReportError(403);
 const data=await loadHomeInsights(account.organization?.organization_id??null,'self',[
  {user_id:account.user.id,display_name:account.profile.full_name??'Mi progreso',learning_position_key:null},
 ],{period:filters.period,team:filters.team||undefined,program:filters.program||undefined,competency:filters.competency||undefined});
 const available=dashboardAvailability(data.errors);
 // Read failures must not produce an apparently complete downloadable report.
 if(!available.progress||!available.evidence)throw new OrbitReportError(503);
 // A valid but out-of-scope team/program filter can produce no personal row.
 // Never return an apparently successful spreadsheet without an authorized
 // snapshot (including when a link was manually constructed).
 const row=data.rows.find(row=>row.user_id===account.user.id);
 if(!row)throw new OrbitReportError(503);
 return {readAt:data.readAt,progressAvailable:available.progress,evidenceAvailable:available.evidence,row};
}
