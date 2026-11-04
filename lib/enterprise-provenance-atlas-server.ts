import 'server-only';
import type {organizationView} from './organization-server';
import type {OrganizationCommand} from './organization-command';
import {timelineMonths} from './enterprise-evidence-timeline';
import {buildProvenanceAtlas,type ProvenancePlan,type ProvenanceEvidence} from './enterprise-provenance-atlas';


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
  return {
    member:{id:member.id,name:member.name,position:member.position,href:member.href!},
    attempts,selectedAttempt:status==='available'&&snapshot?attemptId:null,
    atlas:buildProvenanceAtlas({plans,evidence,prisma:snapshot,prismaStatus:status,asOf}),
  };
}
