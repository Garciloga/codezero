import 'server-only';
import type {organizationView} from './organization-server';
import type {OrganizationCommand} from './organization-command';
import {readWorkspacePages} from './workspace-pages';
import {
  timelineMonths,buildEvidenceTimeline,unavailableEvidenceTimeline,
  type EvidenceTimeline,type ReviewedLearningEvidence,
} from './enterprise-evidence-timeline';

/**
 * Use the same *user-session* PostgREST client and the authorized organization command.
 * No service role, new RPC, unconsented PRISMA sharing or cross-tenant data.
 * Read one 24-month interval in pages instead of 24 complete monthly reports.
 */
export async function loadEnterpriseEvidenceTimeline(
  session:NonNullable<Awaited<ReturnType<typeof organizationView>>>,
  command:OrganizationCommand,
  currentMonth:string,
  asOf:string,
):Promise<EvidenceTimeline>{
  if(session.organization.id!==command.organizationId||session.user.id!==command.viewerId)
    return unavailableEvidenceTimeline(currentMonth,asOf);
  const allowed=command.people.filter(person=>Boolean(person.href)).map(p=>({
    id:p.id,href:p.href,teamIds:p.teamIds,
  }));
  if(!allowed.length)return buildEvidenceTimeline([],[],currentMonth,asOf);
  if(allowed.length>2000)return unavailableEvidenceTimeline(currentMonth,asOf);
  const months=timelineMonths(currentMonth),start=months[0]+'-01T00:00:00.000Z';
  const [year,month]=currentMonth.split('-').map(Number);
  const end=new Date(Date.UTC(year,month,1)).toISOString();
  const results:ReviewedLearningEvidence[]=[];
  try{
    for(let i=0;i<allowed.length;i+=100){
      const ids=allowed.slice(i,i+100).map(p=>p.id);
      const result=await readWorkspacePages<ReviewedLearningEvidence>((a,b)=>
        session.supabase.from('learning_evidence_history')
          .select('id,user_id,observed_at,review_source,critical_errors,competency_scores,kind')
          .eq('organization_id',command.organizationId)
          .in('user_id',ids)
          .gte('observed_at',start)
          .lt('observed_at',end)
          .order('observed_at')
          .order('id')
          .range(a,b)
      );
      if(result.error||!result.data)return unavailableEvidenceTimeline(currentMonth,asOf);
      results.push(...result.data);
      if(results.length>50000)return unavailableEvidenceTimeline(currentMonth,asOf);
    }
    return buildEvidenceTimeline(results,allowed,currentMonth,asOf);
  }catch{
    return unavailableEvidenceTimeline(currentMonth,asOf);
  }
}
