import {validEnterpriseSnapshot,type EnterpriseAnalyticsView,type SafeEnterpriseMetric}
  from './enterprise-projection.ts';

/** An assignment count can identify 1–4 members of a small cohort.
 * Fail closed at the server-to-client boundary. A count of scenarios is
 * a content inventory and is not a count of people. */
export function publicAssignmentCount(count:number|null):number|null{
 if(count===null||!Number.isSafeInteger(count)||count<0)return null;
 return count>0&&count<5?null:count;
}
function copyMetric(cell:SafeEnterpriseMetric):SafeEnterpriseMetric{
 return cell.kind==='withheld'
  ?{kind:'withheld',metric:cell.metric,reason:cell.reason}
  :{kind:'published',metric:cell.metric,numerator:cell.numerator,
    denominator:cell.denominator,population:cell.population,privacyChecked:true};
}
/** Takes only a previously authorized aggregate from the server.
 * Server-side RLS, overlapping-query suppression and cohort privacy still
 * belong to the enterprise adapter; this is data minimization, not auth. */
export function publicEnterpriseView(view:EnterpriseAnalyticsView):EnterpriseAnalyticsView{
 if(view.kind!=='ready')return {kind:view.kind};
 if(view.source!=='authorized_enterprise_aggregate_v1'||
    !validEnterpriseSnapshot(view.snapshot))return {kind:'denied'};
 const s=view.snapshot;
 const snapshot={
  contractVersion:1 as const,organizationId:s.organizationId,readAt:s.readAt,
  privacy:{threshold:5 as const,complementarySuppressionChecked:true as const},
  metrics:{participation:copyMetric(s.metrics.participation),
    coverage:copyMetric(s.metrics.coverage)},
  campaigns:s.campaigns.map(row=>({
   id:row.id,title:row.title,status:row.status,scenarioCount:row.scenarioCount,
   participation:copyMetric(row.participation),
  })),
  scenarios:s.scenarios.map(row=>({
   id:row.id,title:row.title,version:row.version,state:row.state,
   assignmentCount:publicAssignmentCount(row.assignmentCount),
   coverage:copyMetric(row.coverage),
  })),
 };
 return validEnterpriseSnapshot(snapshot)
  ?{kind:'ready',source:'authorized_enterprise_aggregate_v1',snapshot}
  :{kind:'denied'};
}
