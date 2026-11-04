import DevelopmentPlans from '../../../../components/development-plan';
import { redirect } from "next/navigation";
import { requireOrganization } from "../../../../../lib/organization-server";
import LocalizedContent from "../../../../components/localization/server";
import PersonCard, {
  SkillBars,
} from "../../../../components/enterprise/person-card";
import {roleTrainingEnabled,trainingPerson} from '../../../../../lib/role-training-server';
import CompetencyPanel from '../../../../components/enterprise/competency-panel';
import {ROLE_WORKFLOWS} from '../../../../../lib/career-role-workflows';
import ReinforcementPanel from '../../../../components/enterprise/reinforcement-panel';
import DraftCourseAssignment from '../../../../components/enterprise/draft-course-assignment';
import DraftDecisionReview from '../../../../components/enterprise/draft-decision-review';
import DraftUnitReview,{type DraftUnitForReview} from '../../../../components/enterprise/draft-unit-review';
import {createAdminSupabase} from '../../../../../lib/admin';
import EnterprisePersonDossier from '../../../../components/enterprise/enterprise-person-dossier';
import {loadEnterprisePersonDossier} from '../../../../../lib/enterprise-person-dossier-server';
import EnterprisePerformanceDossier from '../../../../components/enterprise/enterprise-performance-dossier';
import {loadEnterprisePerformanceDossier} from '../../../../../lib/enterprise-performance-dossier-server';
import {draftCoursesActive} from '../../../../../lib/draft-course-assignment-policy';
export default async function PersonPage({
  params,
}: {
  params: Promise<{ organizationId: string; userId: string }>;
}) {
  const { organizationId, userId } = await params;
  const d = await requireOrganization(organizationId, [
    "owner",
    "admin",
    "manager",
    "supervisor",
  ]);
  const person = d.people.find((p) => p.user_id === userId);
  if (!person) redirect("/dashboard");
  // A person profile is restricted to the organization owner, admins, direct reports,
  // or a leader who has explicit visibility permission for the target's team.
  const isAdmin=['owner','admin'].includes(d.own.role);
  const teamAccess=!isAdmin&&person.reports_to!==d.user.id?await d.supabase.from('organization_team_members').select('team_id').eq('organization_id',organizationId).eq('user_id',userId):null;
  const grants=teamAccess?.data?.length?await d.supabase.from('organization_team_grants').select('team_id').eq('organization_id',organizationId).eq('user_id',d.user.id).eq('can_view',true):null;
  const permitted=isAdmin||userId===d.user.id||person.reports_to===d.user.id||Boolean(teamAccess?.data?.some(m=>grants?.data?.some(g=>g.team_id===m.team_id)));
  if(!permitted)redirect('/dashboard');
  const preview=draftCoursesActive();
  const availableTeams=preview?await d.supabase.from('organization_teams').select('id,name').eq('organization_id',organizationId):null;
  const pendingDraftDecisions=preview&&(isAdmin||person.reports_to===d.user.id)
    ?await createAdminSupabase().from('organization_course_decision_drafts')
      .select('id,assignment_id,level_number,unit_number,phase_number,option_key,reasoning,evidence_reference,revision')
      .eq('organization_id',organizationId).eq('user_id',userId).eq('status','submitted')
      .order('submitted_at',{ascending:true}).limit(20):null;
  const draftAssignmentsForReview=preview&&(isAdmin||person.reports_to===d.user.id)&&pendingDraftDecisions?.data?.length
    ?await createAdminSupabase().from('organization_course_assignment_drafts').select('id,course_key').eq('organization_id',organizationId).eq('user_id',userId):null;
  const draftAssignmentNames=new Map((draftAssignmentsForReview?.data??[]).map(c=>[c.id,c.course_key]));
  const draftReviewRows=(pendingDraftDecisions?.data??[]).map(entry=>({...entry,course_key:draftAssignmentNames.get(entry.assignment_id)??''}));
  const pendingPractices=preview&&(isAdmin||person.reports_to===d.user.id)
    ?await createAdminSupabase().from('organization_course_practice_drafts')
      .select('assignment_id,course_key,version,unit_id,practice_id,answer,evidence_reference,revision')
      .eq('organization_id',organizationId).eq('user_id',userId).eq('status','submitted').limit(100):null;
  const unitKeys=[...new Set((pendingPractices?.data??[]).map(p=>p.assignment_id+'|'+p.unit_id))]
    .filter(k=>(pendingPractices?.data??[]).filter(p=>p.assignment_id+'|'+p.unit_id===k).length===5).slice(0,5);
  const reviewUnitIds=unitKeys.map(k=>k.split('|')[1]);
  const [unitRows,guideRows]=reviewUnitIds.length?await Promise.all([
    createAdminSupabase().from('draft_course_units').select('course_key,version,unit_id,level_number,position,title,practices').in('unit_id',reviewUnitIds),
    createAdminSupabase().from('draft_course_unit_keys').select('course_key,version,unit_id,instructor').in('unit_id',reviewUnitIds)
  ]):[null,null];
  const unitReviews:DraftUnitForReview[]=unitKeys.flatMap(k=>{
    const [assignmentId,unitId]=k.split('|');const answers=(pendingPractices?.data??[]).filter(p=>p.assignment_id===assignmentId&&p.unit_id===unitId);
    const row=unitRows?.data?.find(x=>x.unit_id===unitId&&x.course_key===answers[0].course_key&&x.version===answers[0].version);
    if(!row)return [];
    const guide=guideRows?.data?.find(x=>x.unit_id===unitId&&x.course_key===row.course_key&&x.version===row.version)?.instructor??null;
    return [{assignment_id:assignmentId,course_key:row.course_key,unit_id:unitId,level_number:row.level_number,position:row.position,title:row.title,practices:row.practices,answers,guide}];
  });
  const [dossier,performance]=await Promise.all([
    loadEnterprisePersonDossier(d,organizationId,userId,new Date().toISOString()).catch(()=>null),
    loadEnterprisePerformanceDossier(d,organizationId,userId).catch(()=>null),
  ]);
  const training=roleTrainingEnabled()?await trainingPerson(userId,organizationId):null;
  const reinforcement=training?await d.supabase.from('learning_assignments').select('activity_key,title,due_at,reinforcement_before,reinforcement_after').eq('organization_id',organizationId).eq('user_id',userId).eq('activity_type','route_unit'):null;
  return (
    <LocalizedContent>
      <main className="wrap">
        <h1>Expediente empresarial 360</h1>
        <p>Aprendizaje, competencias, desarrollo y registros privados disponibles para tu rol. Ninguna revisión académica equivale a desempeño laboral.</p>
        <PersonCard org={organizationId} person={person} />
        <EnterprisePersonDossier data={dossier} org={organizationId} memberId={userId}/>
        <EnterprisePerformanceDossier data={performance} org={organizationId} memberId={userId}/>
        {preview&&<DraftCourseAssignment org={organizationId} target={userId} teams={availableTeams?.data??[]}/>}
        {preview&&Boolean(pendingDraftDecisions?.data?.length)&&<DraftDecisionReview decisions={draftReviewRows}/>}
        {preview&&unitReviews.length>0&&<DraftUnitReview units={unitReviews}/>} 
        {training&&<><section className="card"><h2>Perfil del puesto para aprendizaje</h2><form action="/api/role-training" method="post"><input type="hidden" name="action" value="position"/><input type="hidden" name="organization_id" value={organizationId}/><input type="hidden" name="user_id" value={userId}/><label>Puesto<select name="position" defaultValue={training.profile?.position_key??''} required><option value="" disabled>Elige un puesto</option>{Object.entries(ROLE_WORKFLOWS).map(([key,r])=><option key={key} value={key}>{r.title}</option>)}{training.profiles.some(p=>p.position_key==='product_specialist')&&<option value="product_specialist">Product Specialist</option>}</select></label><button className="btn">Guardar perfil de aprendizaje</button></form></section><DevelopmentPlans org={organizationId} userId={userId} summary={training.summary} canPropose/><CompetencyPanel evidence={training.evidence} profile={training.profile} org={organizationId} userId={userId} canAssign={true}/>
         {reinforcement?.error?<p>No pudimos cargar los refuerzos.</p>:<ReinforcementPanel records={reinforcement?.data??[]}/>}</>}
        <section className="card">
          <h2>Competencias</h2>
          <SkillBars skills={person.competencies} />
        </section>
      </main>
    </LocalizedContent>
  );
}


