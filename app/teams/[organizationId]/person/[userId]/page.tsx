import DevelopmentPlans from '../../../../components/development-plan';
import Link from 'next/link';
import {ShieldCheck, ArrowRight, BriefcaseBusiness, BookOpenCheck, FileText, CheckCircle2, Target, UsersRound} from 'lucide-react';
import styles from './employee-profile-360.module.css';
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
import { Button, Select } from "../../../../ui";
import "../../../../design-system/tokens.css";
import "../../../../design-system/app-components.css";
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
  // Historial de asistencia: solo para administración, la propia persona o su líder directo
  // (las concesiones por equipo NO bastan) y solo si la empresa tiene Time Tracking y existe el empleado.
  const attendanceScope=isAdmin||userId===d.user.id||person.reports_to===d.user.id;
  const [attendanceModule,attendanceEmployee]=attendanceScope?await Promise.all([
    d.supabase.rpc('has_module_access',{p_org:organizationId,p_entitlement:'time_tracking'}),
    createAdminSupabase().from('tt_employees').select('id').eq('organization_id',organizationId).eq('user_id',userId).maybeSingle()
  ]):[null,null];
  const attendanceEmployeeId=attendanceModule?.data===true&&!attendanceEmployee?.error?attendanceEmployee?.data?.id??null:null;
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
  const assigned=Number.isSafeInteger(person.total)&&person.total>=0?person.total:null;
  const completed=Number.isSafeInteger(person.completed)&&person.completed>=0?person.completed:null;
  const progress=assigned!==null&&assigned>0&&completed!==null&&completed<=assigned
    ?Math.round(completed/assigned*100):null;
  const reviewedSkills=person.competencies.filter(skill=>skill.score!==null
    &&Number.isFinite(skill.score)&&skill.score>=0&&skill.score<=100).length;
  const base='/teams/'+encodeURIComponent(organizationId);
  const self=userId===d.user.id;
  return (
    <LocalizedContent>
      <main className={'wrap '+styles.root}>
        <header className={styles.hero}>
          <div>
            <span className={styles.eyebrow}>GARCILOGA · SUITE EMPRESARIAL 360</span>
            <header className="gx-heading"><h1>Expediente profesional 360</h1></header>
            <p className={styles.identity}><strong translate="no">{person.display_name}</strong> · {person.job_title??'Puesto pendiente de definir'}</p>
            <p>Desarrollo, prácticas, competencias y seguimiento conectados a las fuentes autorizadas. La formación no equivale a una evaluación laboral.</p>
            <nav className={styles.topActions} aria-label="Volver a la Suite empresarial">
              <Link prefetch={false} href={base+'/suite-360?vista=personas'}><UsersRound size={16}/> Personas y equipos <ArrowRight size={15}/></Link>
              {self&&<Link prefetch={false} href={base+'/mi-trayectoria'}><BriefcaseBusiness size={16}/> Mi trayectoria <ArrowRight size={15}/></Link>}
            </nav>
          </div>
          <span className={styles.private}><ShieldCheck size={17}/> Acceso empresarial autorizado</span>
        </header>
        <section className={styles.metrics} aria-label="Indicadores académicos del integrante">
          <article><span>Actividades asignadas</span><strong>{assigned===null?'—':assigned}</strong><small>Asignaciones de la organización</small></article>
          <article><span>Actividades completadas</span><strong>{completed===null?'—':completed}</strong><small>Progreso registrado, no simulado</small></article>
          <article><span>Progreso en actividades</span><strong>{progress===null?'—':progress+'%'}</strong><small>Sin asignaciones no se infiere un porcentaje</small></article>
          <article><span>Competencias con práctica evaluada</span><strong>{reviewedSkills}</strong><small>Resultados de práctica, no desempeño laboral</small></article>
        </section>
        <nav className={styles.sectionNav} aria-label="Secciones del expediente">
          <a href="#perfil"><UsersRound size={16}/> Perfil</a>
          <a href="#contratos"><FileText size={16}/> Contratos</a>
          <a href="#evidencia"><BookOpenCheck size={16}/> Evidencia y desarrollo</a>
          <a href="#desempeno"><CheckCircle2 size={16}/> Desempeño autorizado</a>
          <a href="#competencias"><Target size={16}/> Competencias</a>
        </nav>
        <section id="perfil" className={styles.moduleSection} aria-label="Perfil del integrante">
          <div className={styles.sectionHeading}><span className={styles.eyebrow}>IDENTIDAD · EQUIPO · PUESTO</span><h2>Perfil y contexto del integrante</h2>
            <p>Solo información visible conforme a los permisos vigentes de tu organización.</p></div>
          <PersonCard org={organizationId} person={person}/>
        </section>
        <section id="contratos" className={styles.moduleSection} aria-label="Condiciones laborales">
          <div className={styles.sectionHeading}><span className={styles.eyebrow}>DOCUMENTOS · RELACIÓN LABORAL</span>
            <h2>Contratos del empleado</h2>
            <p>Consulta el puesto, la fecha real de ingreso, vigencia y condiciones contractuales. Los documentos se guardan con acceso privado y versiones auditadas.</p></div>
          <div className={styles.formCard}>
            <p>Las condiciones de trabajo se gestionan sin modificar la trayectoria de aprendizaje y sin activar nómina.</p>
            <Link prefetch={false} className="btn secondary" href={base+'/person/'+encodeURIComponent(userId)+'/contracts'}>
              <FileText size={16}/> Abrir contratos y documentos
            </Link>
            {attendanceScope&&<Link prefetch={false} className="btn secondary" href={'/documentos/persona/'+encodeURIComponent(userId)+'?empresa='+encodeURIComponent(organizationId)}>
              <FileText size={16}/> Abrir archivero de documentos
            </Link>}
          </div>
        </section>
        {attendanceEmployeeId&&<section id="asistencia" className={styles.moduleSection} aria-label="Asistencia">
          <div className={styles.sectionHeading}><span className={styles.eyebrow}>CONTROL HORARIO · SOLO LECTURA</span>
            <h2>Historial de asistencia</h2>
            <p>Hoja de tiempo por periodo: turnos, marcas, horas previstas vs. trabajadas, horas extra, ausencias y correcciones.</p></div>
          <div className={styles.formCard}>
            <Link prefetch={false} className="btn secondary" href={'/asistencia/historial?empresa='+encodeURIComponent(organizationId)+'&empleado='+encodeURIComponent(attendanceEmployeeId)}>
              <FileText size={16}/> Abrir historial de asistencia
            </Link>
          </div>
        </section>}
        <section id="evidencia" className={styles.moduleSection} aria-label="Evidencia y seguimiento">
          <div className={styles.sectionHeading}><span className={styles.eyebrow}>HISTORIAL AUTORIZADO</span><h2>Evidencias y desarrollo</h2>
            <p>La cronología se construye a partir de registros reales, sin rellenar periodos vacíos.</p></div>
          <EnterprisePersonDossier data={dossier} org={organizationId} memberId={userId}/>
        </section>
        <section id="desempeno" className={styles.moduleSection} aria-label="Desempeño autorizado">
          <div className={styles.sectionHeading}><span className={styles.eyebrow}>CONSENTIMIENTO · PRIVACIDAD</span><h2>Desempeño y seguimiento 360</h2>
            <p>Los resultados solo aparecen cuando el módulo y sus permisos están habilitados. No se calculan puntuaciones de muestra.</p></div>
          <EnterprisePerformanceDossier data={performance} org={organizationId} memberId={userId}/>
        </section>
        {preview&&<section className={styles.moduleSection} aria-label="Formación empresarial habilitada">
          <div className={styles.sectionHeading}><span className={styles.eyebrow}>OPERACIÓN ACADÉMICA</span><h2>Formación y revisiones</h2></div>
          <DraftCourseAssignment org={organizationId} target={userId} teams={availableTeams?.data??[]}/>
          {Boolean(pendingDraftDecisions?.data?.length)&&<DraftDecisionReview decisions={draftReviewRows}/>}
          {unitReviews.length>0&&<DraftUnitReview units={unitReviews}/>}
        </section>}
        {training&&<section className={styles.moduleSection} aria-label="Perfil de formación por puesto">
          <div className={styles.sectionHeading}><span className={styles.eyebrow}>PLAN DE APRENDIZAJE</span><h2>Perfil y ruta del puesto</h2></div>
          <div className={styles.formCard}><h3>Perfil del puesto para aprendizaje</h3>
            <form action="/api/role-training" method="post"><input type="hidden" name="action" value="position"/><input type="hidden" name="organization_id" value={organizationId}/><input type="hidden" name="user_id" value={userId}/>
              <Select label="Puesto" name="position" mark="required" placeholder="Elige un puesto" defaultValue={training.profile?.position_key??undefined} options={[...Object.entries(ROLE_WORKFLOWS).map(([key,r])=>({id:key,label:String(r.title)})),...(training.profiles.some(p=>p.position_key==='product_specialist')?[{id:'product_specialist',label:'Product Specialist'}]:[])]}/>
              <Button type="submit">Guardar perfil de aprendizaje</Button>
            </form>
          </div>
          <DevelopmentPlans org={organizationId} userId={userId} summary={training.summary} canPropose/>
          <CompetencyPanel evidence={training.evidence} profile={training.profile} org={organizationId} userId={userId} canAssign={true}/>
          {reinforcement?.error?<p role="status">No pudimos cargar los refuerzos.</p>:<ReinforcementPanel records={reinforcement?.data??[]}/>}
        </section>}
        <section id="competencias" className={styles.moduleSection} aria-label="Competencias revisadas">
          <div className={styles.sectionHeading}><span className={styles.eyebrow}>COMPETENCIAS · FUENTE ACADÉMICA</span><h2>Competencias y práctica</h2>
            <p>Los resultados ausentes se muestran como ausentes, nunca como cero ni como una calificación laboral.</p></div>
          <div className={styles.formCard}><SkillBars skills={person.competencies}/></div>
        </section>
        <footer className={styles.footer}><ShieldCheck size={16}/> Expediente restringido a este integrante y a las personas autorizadas por la empresa. Cada módulo conserva sus propios controles de acceso.</footer>
      </main>
    </LocalizedContent>
  );
}
