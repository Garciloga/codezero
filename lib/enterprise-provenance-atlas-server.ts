import 'server-only';
import type {organizationView} from './organization-server';
import type {OrganizationCommand} from './organization-command';
import {timelineMonths} from './enterprise-evidence-timeline';
import {buildProvenanceAtlas,type ProvenancePlan,type ProvenanceEvidence} from './enterprise-provenance-atlas';
import {addOperationalTrace,type OperationalCheckin,type OperationalMeeting,type OperationalProject,type OperationalProjectEvent} from './enterprise-operational-trace';
import {extendEnterpriseContinuity,type MentorPair,type MentoringSession,type TrainingCampaign,type TrainingCampaignResult} from './enterprise-360-continuity';



/**
 * Private, read-only provenance view of ONE scoped employee.
 * Authorization is the intersection of command projection and Supabase RLS;
 * PRISMA sharing uses its separate, twice-checked per-attempt permission RPC.
 */
export async function loadPersonProvenance(
  session:NonNullable<Awaited<ReturnType<typeof organizationView>>>,
  command:OrganizationCommand,
  memberId:string,
  attemptId:string|null,
  asOf:string,
){
  if(command.organizationId!==session.organization.id||command.viewerId!==session.user.id||
     !['owner','admin','manager','supervisor'].includes(session.own.role))
    return null;
  const member=command.people.find(p=>p.id===memberId&&Boolean(p.href));
  if(!member)return null;

  const now=Date.parse(asOf);
  if(!Number.isFinite(now))return null;
  const month=asOf.slice(0,7);
  const start=timelineMonths(month)[0]+'-01T00:00:00.000Z';
  // Strictly use the viewer's JWT/RLS client; never a service-role or a global roster.
  const [plansResult,evidenceResult]=await Promise.allSettled([
    session.supabase.from('learning_development_plans')
      .select('id,goals,created_at,due_at,state')
      .eq('organization_id',command.organizationId).eq('user_id',memberId)
      .order('created_at',{ascending:false}).limit(60),
    session.supabase.from('learning_evidence_history')
      .select('id,observed_at,review_source,kind,critical_errors,competency_scores')
      .eq('organization_id',command.organizationId).eq('user_id',memberId)
      .gte('observed_at',start).lte('observed_at',asOf)
      .order('observed_at',{ascending:false}).limit(150),
  ]);
  const plans=plansResult.status==='fulfilled'&&!plansResult.value.error
    ?(plansResult.value.data??[]) as ProvenancePlan[]:null;
  const evidence=evidenceResult.status==='fulfilled'&&!evidenceResult.value.error
    ?(evidenceResult.value.data??[]) as ProvenanceEvidence[]:null;

  let attempts:{id:string;updatedAt:string}[]=[];
  let status:'disabled'|'not_shared'|'available'|'unavailable'='disabled';
  let snapshot:Awaited<ReturnType<typeof import('./prisma-evolution/narrative/team-sharing-server').readSharedSeasonMap>>|null=null;
  const {individualTeamMapEnabled,sharedSeasonList,readSharedSeasonMap}=await import('./prisma-evolution/narrative/team-sharing-server');
  if(individualTeamMapEnabled()){
    try{
      attempts=await sharedSeasonList(command.organizationId,memberId);
      status=attempts.length?'available':'not_shared';
      if(attemptId){
        // Never accept an arbitrary attempt ID from query parameters.
        if(!attempts.some(item=>item.id===attemptId))return null;
        snapshot=await readSharedSeasonMap(command.organizationId,memberId,attemptId);
      }
    }catch{
      status='unavailable';attempts=[];snapshot=null;
    }
  }else if(attemptId){
    return null;
  }
  // Operational records are read with the actor's JWT only.
  // Check-ins must be explicitly shared; one-to-ones and projects must be
  // created/managed by this viewer. Database RLS is an independent second gate.
  const [checkinsResult,meetingsResult,projectsResult]=await Promise.allSettled([
    session.supabase.from('suite_growth_checkins')
      .select('id,owner_id,plan_id,week_number,shared_with_manager,created_at')
      .eq('organization_id',command.organizationId)
      .eq('owner_id',memberId).eq('shared_with_manager',true)
      .lte('created_at',asOf).order('created_at',{ascending:false}).limit(60),
    session.supabase.from('suite_one_on_ones')
      .select('id,employee_id,manager_id,created_at,starts_at,status')
      .eq('organization_id',command.organizationId).eq('employee_id',memberId)
      .eq('manager_id',session.user.id)
      .lte('created_at',asOf).order('created_at',{ascending:false}).limit(60),
    session.supabase.from('suite_enterprise_projects')
      .select('id,assigned_to,assigned_by,title,state,created_at')
      .eq('organization_id',command.organizationId)
      .eq('assigned_to',memberId).eq('assigned_by',session.user.id)
      .lte('created_at',asOf).order('created_at',{ascending:false}).limit(8),
  ]);
  const ready=<T,>(result:PromiseSettledResult<{data:T[]|null;error:unknown}>):T[]|null=>
    result.status==='fulfilled'&&!result.value.error?result.value.data??[]:null;
  const checkins=ready<OperationalCheckin>(checkinsResult);
  const meetings=ready<OperationalMeeting>(meetingsResult);
  const projects=ready<OperationalProject>(projectsResult);
  let projectEvents:OperationalProjectEvent[]|null=projects===null?null:[];
  if(projects?.length){
    try{
      const result=await session.supabase.from('suite_enterprise_project_events')
        .select('id,project_id,action,from_state,to_state,occurred_at')
        .eq('organization_id',command.organizationId)
        .in('project_id',projects.map(project=>project.id))
        .lte('occurred_at',asOf).order('occurred_at',{ascending:false}).limit(180);
      projectEvents=result.error?null:(result.data??[]) as OperationalProjectEvent[];
    }catch{projectEvents=null;}
  }
  const provenance=buildProvenanceAtlas({plans,evidence,prisma:snapshot,prismaStatus:status,asOf});
  const atlas=addOperationalTrace(provenance,{
    data:{checkins,meetings,projects,projectEvents},
    memberId,viewerId:session.user.id,asOf,
  });
  // Read only agreements in which the viewer is this person's mentor and both
  // sides accepted. The two tables enforce separate participant-only RLS.
  const mentoringPairResult=await Promise.allSettled([
    session.supabase.from('mentoring_pairs')
      .select('id,mentor_id,mentee_id,mentor_accepted_at,mentee_accepted_at,ended_at,created_at')
      .eq('organization_id',command.organizationId).eq('mentor_id',session.user.id)
      .eq('mentee_id',memberId).not('mentor_accepted_at','is',null)
      .not('mentee_accepted_at','is',null).is('ended_at',null)
      .lte('created_at',asOf).order('created_at',{ascending:false}).limit(12),
  ]);
  const pairs=ready<MentorPair>(mentoringPairResult[0]);
  let sessions:MentoringSession[]|null=pairs===null?null:[];
  if(pairs?.length){
    try{
      const result=await session.supabase.from('suite_mentoring_sessions')
        .select('id,pair_id,created_at,scheduled_at,state')
        .eq('organization_id',command.organizationId)
        .in('pair_id',pairs.map(pair=>pair.id))
        .lte('created_at',asOf).order('created_at',{ascending:false}).limit(100);
      sessions=result.error?null:(result.data??[]) as MentoringSession[];
    }catch{sessions=null;}
  }
  // Authoritative recipient and creator relationship, with campaign RLS as
  // the independent guard. Processing is NOT course completion or delivery.
  const campaignResult=await Promise.allSettled([
    session.supabase.from('suite_training_campaigns')
      .select('id,created_by,recipient_ids,title,state,created_at,dispatched_at')
      .eq('organization_id',command.organizationId)
      .eq('created_by',session.user.id)
      .contains('recipient_ids',[memberId])
      .lte('created_at',asOf).order('created_at',{ascending:false}).limit(20),
  ]);
  const campaigns=ready<TrainingCampaign>(campaignResult[0]);
  let campaignResults:TrainingCampaignResult[]|null=campaigns===null?null:[];
  if(campaigns?.length){
    try{
      const result=await session.supabase.from('suite_training_campaign_results')
        .select('campaign_id,recipient_id,decision,processed_at,email_queued')
        .eq('organization_id',command.organizationId)
        .eq('recipient_id',memberId)
        .in('campaign_id',campaigns.map(campaign=>campaign.id))
        .limit(80);
      campaignResults=result.error?null:(result.data??[]) as TrainingCampaignResult[];
    }catch{campaignResults=null;}
  }
  const fullAtlas=extendEnterpriseContinuity(atlas,{
    data:{pairs,sessions,campaigns,campaignResults},
    memberId,viewerId:session.user.id,asOf,campaignAccess:true,
  });
  return {
    member:{id:member.id,name:member.name,position:member.position,href:member.href!},
    attempts,selectedAttempt:status==='available'&&snapshot?attemptId:null,
    atlas:fullAtlas,
  };
}
