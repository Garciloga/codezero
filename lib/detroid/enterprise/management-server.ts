import 'server-only';
import {collaborationSummary,cooperativeMissionsEnabled} from '../../evolution/cooperative-mission';
import {orgTemplatesEnabled} from '../../evolution/scenario-studio';
import {workspaceUser} from '../../workspace-server';
import {createAdminSupabase} from '../../admin';
import {readWorkspacePages} from '../../workspace-pages';
import {roleTrainingEnabled} from '../../role-training-policy';
import {findTrainingActivity} from '../../role-training-content';
import {FIRST_CHAPTER} from '../campaign';
import {prismaLaboratoryEnabled} from './runtime-server';
import {corporateTeamService,type TeamRosterSource} from './team-simulation';
import {corporateEvaluationService} from './evaluation';
import {companyLibraryService} from './company-library';
import {editorialHash,editorialService} from './versioning';
import {projectCorporateParticipantDecisionMap} from '../team-decision-map';
import {requireLaboratoryPermission,mayUseLaboratory} from './access';
import {supabaseTeamJournalRepository,supabaseEvaluationRepository,supabaseEditorialRepository,supabaseCompanyLibraryRepository,
 supabasePublishedScenarioSource,supabaseParticipantTeamJournalRepository,supabaseParticipantEvaluationRepository,
 supabaseParticipantAssignmentSource,supabaseParticipantPublishedScenarioSource,type LaboratoryDbClient} from './supabase-laboratory-store';
import type {LaboratoryAccessSource,LaboratoryAccessSnapshot} from './contracts';
export function prismaManagementEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_DETROID_LABORATORY_WRITE==='1'&&prismaLaboratoryEnabled(env);
}
export function corporateTeamDecisionMapEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_PRISMA_TEAM_DECISION_MAP_CORPORATE==='1'&&prismaManagementEnabled(env);
}
export async function corporateManagementSession(){
 if(!prismaManagementEnabled())return null;
 const session=await workspaceUser();if(!session)return null;
 const actorId=session.user.id,admin=createAdminSupabase(),client=session.supabase;
 // Real JWT transport for all facilitator journals. Service transport is used
 // only by existing actor-bound participant RPCs, never by a browser.
 const jwt=client as unknown as LaboratoryDbClient,serviceDb=admin as unknown as LaboratoryDbClient;
 const revalidate=async()=>{const fresh=await workspaceUser();return fresh?.user.id===actorId&&fresh.profile.role===session.profile.role&&fresh.profile.plan_name===session.profile.plan_name;};
 const access:LaboratoryAccessSource={async loadAccessSnapshot(userId,organizationId){
  if(userId!==actorId||!await revalidate())return null;
  const {data,error}=await admin.rpc('detroid_laboratory_access_snapshot',{p_actor:actorId,p_org:organizationId});
  if(error)throw Error('LAB_ACCESS_UNAVAILABLE');return data as LaboratoryAccessSnapshot|null;
 }};
 const roster:TeamRosterSource={async member(userId,organizationId,teamId){
  if(!await revalidate())throw Error('FORBIDDEN');
  const [profile,member,org,team,seat]=await Promise.all([
   admin.from('profiles').select('id,status').eq('id',userId).maybeSingle(),
   admin.from('organization_memberships').select('active').eq('user_id',userId).eq('organization_id',organizationId).maybeSingle(),
   admin.from('organizations').select('active').eq('id',organizationId).maybeSingle(),
   admin.from('organization_teams').select('id').eq('organization_id',organizationId).eq('id',teamId).maybeSingle(),
   admin.from('organization_team_members').select('user_id').eq('organization_id',organizationId).eq('team_id',teamId).eq('user_id',userId).maybeSingle(),
  ]);
  if([profile,member,org,team,seat].some(r=>r.error))throw Error('TEAM_MEMBERSHIP_UNAVAILABLE');
  if(!await revalidate())throw Error('FORBIDDEN');
  return {userId,organizationId,teamId,profileActive:profile.data?.status==='active',membershipActive:member.data?.active===true,
   organizationActive:org.data?.active===true,teamActive:!!team.data,teamMemberActive:!!seat.data};
 }};
 const templates={async getApprovedTemplate(id:string,version:number){
  if(id===FIRST_CHAPTER.id&&version===1)return {id,version,status:'approved' as const,scope:{kind:'global' as const},scenario:structuredClone(FIRST_CHAPTER)};
  // Garciloga Evolution F5: organization templates, read with the user's JWT (RLS: lab edit permission in that organization).
  // The editor still rejects any template whose organization differs from the draft's.
  if(!orgTemplatesEnabled()||!/^org-[0-9a-f]{12}-[A-Za-z0-9_-]{1,80}$/.test(id)||!Number.isSafeInteger(version)||version<1)return null;
  const {data,error}=await client.from('prisma_organization_templates').select('template_id,version,organization_id,scenario').eq('template_id',id).eq('version',version).eq('active',true).maybeSingle();
  if(error)throw Error('TEMPLATE_UNAVAILABLE');
  return data?{id,version,status:'approved' as const,scope:{kind:'organization' as const,organizationId:data.organization_id as string},scenario:data.scenario}:null;
 }};
 const training={async findActivity(key:string){
  if(!roleTrainingEnabled()||!findTrainingActivity(key))return null;
  const {data,error}=await client.from('learning_activity_catalog').select('content_key,active').eq('content_key',key).eq('active',true).maybeSingle();
  if(error)throw Error('CATALOG_UNAVAILABLE');return data?{key:data.content_key,active:data.active}:null;
 }};
 const teamRepo=supabaseTeamJournalRepository(jwt),evaluationRepo=supabaseEvaluationRepository(jwt);
 const personalRepo=supabaseParticipantTeamJournalRepository(serviceDb,actorId),personalEval=supabaseParticipantEvaluationRepository(serviceDb,actorId);
 const scenarios=supabasePublishedScenarioSource(jwt),personalScenarios=supabaseParticipantPublishedScenarioSource(serviceDb,actorId);
 const participantAssignment=supabaseParticipantAssignmentSource(serviceDb,actorId);
 const company=companyLibraryService({repository:supabaseCompanyLibraryRepository(jwt),access});
 const editor=editorialService({repository:supabaseEditorialRepository(jwt),access,templates});
 const team=corporateTeamService({repository:teamRepo,access,roster,scenarios});
 const participantTeam=corporateTeamService({repository:personalRepo,access,roster,scenarios:personalScenarios});
 const evaluation=corporateEvaluationService({repository:evaluationRepo,team:teamRepo,roster,scenarios,access,training});
 const participantEvaluation=corporateEvaluationService({repository:personalEval,team:participantAssignment,roster,scenarios:personalScenarios,access,training});
 async function context(organizationId?:string,teamId?:string){
  const memberships=await readWorkspacePages<{organization_id:string}>((a,b)=>client.from('organization_memberships').select('organization_id').eq('user_id',actorId).eq('active',true).order('organization_id').range(a,b));
  if(memberships.error||!memberships.data)throw Error('LAB_ACCESS_UNAVAILABLE');
  const ids=memberships.data.map(m=>m.organization_id);
  const organizations=ids.length?await client.from('organizations').select('id,name').in('id',ids).eq('active',true):{data:[],error:null};
  if(organizations.error)throw Error('LAB_ACCESS_UNAVAILABLE');
  if(!organizationId)return {organizations:organizations.data??[],teams:[],members:[]};
  if(!ids.includes(organizationId))throw Error('NOT_FOUND');
  const snap=await access.loadAccessSnapshot(actorId,organizationId);
  const result=await client.from('organization_teams').select('id,name').eq('organization_id',organizationId);
  if(result.error)throw Error('LAB_ACCESS_UNAVAILABLE');
  const teams=(result.data??[]).filter(t=>mayUseLaboratory(snap,actorId,{organizationId,teamId:t.id},'read'));
  let members:{id:string;name:string}[]=[];
  if(teamId){
   await requireLaboratoryPermission(access,actorId,{organizationId,teamId},'read');
   const rows=await readWorkspacePages<{user_id:string}>((a,b)=>admin.from('organization_team_members').select('user_id').eq('organization_id',organizationId).eq('team_id',teamId).order('user_id').range(a,b));
   if(rows.error||!rows.data)throw Error('TEAM_MEMBERSHIP_UNAVAILABLE');
   if(!teams.some(t=>t.id===teamId))throw Error('NOT_FOUND');
   for(let start=0;start<rows.data.length;start+=100){
    const ids=rows.data.slice(start,start+100).map(r=>r.user_id);
    const [active,names]=await Promise.all([
     admin.from('organization_memberships').select('user_id').eq('organization_id',organizationId).eq('active',true).in('user_id',ids),
     admin.from('profiles').select('id,full_name').eq('status','active').in('id',ids),
    ]);
    if(active.error||names.error)throw Error('TEAM_MEMBERSHIP_UNAVAILABLE');
    const allowed=new Set((active.data??[]).map(m=>m.user_id));
    members.push(...(names.data??[]).filter(p=>allowed.has(p.id)).map(p=>({id:p.id,name:p.full_name??'Integrante'})));
   }
   await requireLaboratoryPermission(access,actorId,{organizationId,teamId},'read');
  }
  if(!await revalidate())throw Error('FORBIDDEN');
  const latest=await access.loadAccessSnapshot(actorId,organizationId);
  if(!latest||teamId&&!mayUseLaboratory(latest,actorId,{organizationId,teamId},'read'))throw Error('NOT_FOUND');
  return {organizations:organizations.data??[],teams:teams.filter(t=>mayUseLaboratory(latest,actorId,{organizationId,teamId:t.id},'read')),members};
 }
 async function read(kind:string,organizationId:string,resourceId:string,version:number,teamId?:string,participantId?:string){
  const scope={organizationId,teamId};let result:unknown;
  if(kind==='company')result=await company.read(actorId,{organizationId,companyId:resourceId});
  else if(kind==='scenario'){
   const value=await editor.read(actorId,{...scope,scenarioId:resourceId,version});
   const raw=await supabaseEditorialRepository(jwt).read({...scope,scenarioId:resourceId});
   await requireLaboratoryPermission(access,actorId,scope,'read');
   if(JSON.stringify(raw?.versions.find(v=>v.version===version)??null)!==JSON.stringify(value))throw Error('REVISION_CONFLICT');
   result={version:value,revision:raw?.revision??0,audit:raw?.audit.map(({sequence,version,action,actorId,at,from,to})=>({sequence,version,action,actorId,at,from,to}))??[]};
  }else if(kind==='template'){
   await requireLaboratoryPermission(access,actorId,scope,'edit');result=await templates.getApprovedTemplate(resourceId,version);
   await requireLaboratoryPermission(access,actorId,scope,'edit');
  }else{
   if(!teamId)throw Error('INVALID_REQUEST');const s={organizationId,teamId,assignmentId:resourceId};
   if(kind==='team'){
    const snapshot=await access.loadAccessSnapshot(actorId,organizationId);
    if(mayUseLaboratory(snapshot,actorId,scope,'read')){
     const row=await teamRepo.read(s);if(!row)throw Error('NOT_FOUND');
     await requireLaboratoryPermission(access,actorId,scope,'read');
     result={assignmentId:row.assignmentId,revision:row.revision,status:row.status,decisions:row.decisions.length,choices:[],ownDecisions:[]};
    }else{
     const view=await participantTeam.view(actorId,s),row=await participantAssignment.read(s);
     if(!row||row.revision!==view.revision)throw Error('REVISION_CONFLICT');
     result={...view,ownDecisions:row.decisions.flatMap((d,i)=>d.userId===actorId?[{sequence:i+1,...d.command}]:[])};
    }
   }else if(kind==='evaluation'){
    const target=participantId??actorId,own=target===actorId;
    if(!own)await requireLaboratoryPermission(access,actorId,scope,'read');
    const value=await (own?participantEvaluation:evaluation).view(actorId,s,target);
    const row=await (own?personalEval:evaluationRepo).read(s);
    if(JSON.stringify(row?.submissions.find(v=>v.participantId===target)??null)!==JSON.stringify(value))throw Error('REVISION_CONFLICT');
    const assignment=await (own?participantAssignment:teamRepo).read(s);
    const scenario=assignment?await (own?personalScenarios:scenarios).version(s,assignment.scenarioId,assignment.scenarioVersion):null;
    if(!own)await requireLaboratoryPermission(access,actorId,scope,'review');
    result={submission:value,revision:row?.revision??0,rubrics:scenario?.content.rubrics??[],participantDecisions:assignment?.decisions.flatMap((d,i)=>d.userId===target?[{sequence:i+1,...d.command}]:[])??[]};
   }else if(kind==='collaboration'){
    // Garciloga Evolution F8: aggregate by fictional role; contributions() requires lab read permission.
    if(!cooperativeMissionsEnabled())throw Error('NOT_FOUND');
    const contributions=await team.contributions(actorId,s),row=await teamRepo.read(s);if(!row)throw Error('NOT_FOUND');
    result=collaborationSummary(contributions,[...new Set(row.seats.map(seat=>seat.fictionalActorId))]);
   }else throw Error('INVALID_REQUEST');
  }
  if(!await revalidate())throw Error('FORBIDDEN');return result;
 }
 /**
  * A team assignment is one shared simulation; show ONLY this member's
  * contributed decisions. Do not confuse them with their private Prisma story.
  * JWT/RLS protects both journal and published editorial lookup.
  */
 async function decisionMap(organizationId:string,teamId:string,assignmentId:string,memberId:string){
  if(!corporateTeamDecisionMapEnabled())throw Error('NOT_FOUND');
  const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const ID=/^[A-Za-z0-9_-]{1,100}$/;
  if(!UUID.test(organizationId)||!UUID.test(teamId)||!UUID.test(memberId)||
     !ID.test(assignmentId)||['__proto__','constructor','prototype'].includes(assignmentId))
    throw Error('NOT_FOUND');
  const scope={organizationId,teamId,assignmentId};
  await requireLaboratoryPermission(access,actorId,scope,'read');
  const [row,member]=await Promise.all([
   teamRepo.read(scope),roster.member(memberId,organizationId,teamId),
  ]);
  if(!row||row.organizationId!==organizationId||row.teamId!==teamId||row.assignmentId!==assignmentId||
     !member||!member.profileActive||!member.organizationActive||!member.membershipActive||
     !member.teamActive||!member.teamMemberActive||
     !row.seats.some(seat=>seat.userId===memberId))
   throw Error('NOT_FOUND');
  const version=await scenarios.version(scope,row.scenarioId,row.scenarioVersion);
  if(!version||version.version!==row.scenarioVersion||
     !['published','archived'].includes(version.state)||!version.publishedAt||
     !version.review?.privacyReviewed||version.review.decision!=='approve'||
     version.content.id!==row.scenarioId||
     version.content.organizationId!==organizationId||version.content.teamId!==teamId||
     version.content.scenario.id!==row.scenarioId||
     version.content.scenario.version!==row.scenarioVersion||
     version.contentHash!==row.scenarioHash||
     editorialHash(version.content)!==version.contentHash)
    throw Error('NOT_FOUND');
  const profile=await admin.from('profiles').select('id,full_name,status').eq('id',memberId).maybeSingle();
  if(profile.error||profile.data?.id!==memberId||profile.data.status!=='active')
    throw Error('NOT_FOUND');
  const snapshot=projectCorporateParticipantDecisionMap({
   scenario:version.content.scenario,decisions:row.decisions,audit:row.audit,
   memberId,memberLabel:(profile.data.full_name?.trim()||'Integrante del equipo').slice(0,100),
  });
  // Revalidate after every awaited access stage; never return a snapshot after
  // a revocation, replacement of the assignment or scenario changes.
  await requireLaboratoryPermission(access,actorId,scope,'read');
  if(!await revalidate())throw Error('NOT_FOUND');
  const [latest,stillMember]=await Promise.all([
   teamRepo.read(scope),roster.member(memberId,organizationId,teamId),
  ]);
  if(!latest||latest.revision!==row.revision||
     latest.scenarioHash!==row.scenarioHash||
     !stillMember?.profileActive||!stillMember.membershipActive||
     !stillMember.organizationActive||!stillMember.teamActive||!stillMember.teamMemberActive)
   throw Error('NOT_FOUND');
  await requireLaboratoryPermission(access,actorId,scope,'read');
  return snapshot;
 }
 return {actorId,access,revalidate,company,editor,team,participantTeam,evaluation,participantEvaluation,context,read,decisionMap};
}
