import {notFound} from 'next/navigation';
import {requireOrganization} from '../../../../lib/organization-server';
import {loadOrganizationCommand} from '../../../../lib/organization-command-server';
import {enterpriseIntelligence} from '../../../../lib/enterprise-intelligence';
import {loadEnterpriseEvidenceTimeline} from '../../../../lib/enterprise-evidence-timeline-server';
import {workspaceEnabled} from '../../../../lib/workspace-sandbox';
import LocalizedContent from '../../../components/localization/server';
import EnterpriseSuite360,{type EnterpriseSuiteSection} from '../../../components/enterprise/enterprise-suite-360';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {courseAssignmentsEnabled} from '../../../../lib/course-assignments';
import {projectEnterpriseCoursePanel} from '../../../../lib/enterprise-course-operations';
import {enterpriseDevelopmentPanel} from '../../../../lib/enterprise-development-operations-server';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";

export const dynamic='force-dynamic';
export const metadata={title:'Suite empresarial 360 · Garciloga',robots:{index:false,follow:false}};
const LEADERS=['owner','admin','manager','supervisor'];

/** Production only. All data originate from the already-scoped organization command. */
export default async function EnterpriseSuitePage({params,searchParams}:{
  params:Promise<{organizationId:string}>;
  searchParams:Promise<{vista?:string;integrante?:string;intento?:string;done?:string;error?:string;n?:string;op?:string}>;
}){
  const {organizationId:org}=await params;
  const {vista,integrante,intento,done,error,n,op}=await searchParams;
  const authorizedViews:EnterpriseSuiteSection[]=['resumen','misiones','personas','competencias','red','decisiones','evolucion','estrategia','operacion','informe'];
  const initialSection=authorizedViews.includes(vista as EnterpriseSuiteSection)?vista as EnterpriseSuiteSection:'resumen';
  if(!workspaceEnabled())notFound();
  const session=await requireOrganization(org,LEADERS);
  const command=await loadOrganizationCommand(session,'all').catch(()=>null);
  const asOf=new Date().toISOString();
  const currentMonth=asOf.slice(0,7);
  const evidenceTimeline=command?await loadEnterpriseEvidenceTimeline(session,command,currentMonth,asOf):null;
  // Optional feature gates load lazily to keep the teams' localization bundle focused
  // on authored interface copy, not the whole PRISMA narrative dependency graph.
  const [prisma,sharing,growth]=await Promise.all([
    import('../../../../lib/detroid/prisma-analytics-server').then(mod=>mod.prismaAnalyticsEnabled()),
    import('../../../../lib/prisma-evolution/narrative/team-sharing-server').then(mod=>mod.individualTeamMapEnabled()),
    import('../../../../lib/growth-suite/advanced-feature').then(mod=>mod.growthAdvancedEnabled()),
  ]);
  const consented=prisma&&sharing;
  let sharedDecision:import('../../../../lib/enterprise-shared-decision').EnterpriseSharedDecision|null=null;
  if((integrante!==undefined||intento!==undefined)&&initialSection==='decisiones'){
    const ATTEMPT=/^[A-Za-z0-9_-]{1,100}$/;
    if(!consented||!isUuid(integrante)||
      (intento!==undefined&&(typeof intento!=='string'||!ATTEMPT.test(intento)||['constructor','prototype','__proto__'].includes(intento))))notFound();
    const member=command?.people.find(p=>p.id===integrante&&typeof p.href==='string'&&p.href.includes('/person/'));
    if(!member)notFound();
    try{
      // Lazy-load the narrative source only for a consented, authorized attempt.
      // Keep long PRISMA text out of the general teams localization bundle.
      const {sharedSeasonList,readSharedSeasonMap}=await import('../../../../lib/prisma-evolution/narrative/team-sharing-server');
      const attempts=await sharedSeasonList(org,member.id);
      const selected=typeof intento==='string'?intento:attempts[0]?.id??null;
      if(selected&&!attempts.some(a=>a.id===selected))notFound();
      const snapshot=selected?await readSharedSeasonMap(org,member.id,selected):null;
      sharedDecision={memberId:member.id,memberName:member.name,attempts,selectedAttempt:selected,snapshot};
    }catch(error){if(error instanceof Error&&error.message==='NOT_FOUND')notFound();throw error;}
  }
  const coursesEnabled=courseAssignmentsEnabled();
  let courses:import('../../../../lib/enterprise-course-operations').EnterpriseCoursePanel|null=null;
  if(coursesEnabled&&command){
    try{
      const {courseAssignmentContext}=await import('../../../../lib/course-assignments-server');
      const context=await courseAssignmentContext(org);
      if(context)courses=projectEnterpriseCoursePanel(command,context,new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'}));
    }catch{
      // Fail closed: do not fabricate courses or enrolled people on a source outage.
    }
  }
  const development=command?await enterpriseDevelopmentPanel(org,session,command,growth).catch(()=>null):null;
  const developmentNotice=initialSection==='operacion'&&['meeting','mentor','plan'].includes(op??'')&&(done||error)?
    {op:op as 'meeting'|'mentor'|'plan',ok:Boolean(done)&&!error}:null;
  const operationNotice=initialSection==='operacion'&&error&&(!op||op==='course')?{kind:'error' as const}:
    initialSection==='operacion'&&done==='assign'&&/^\d{1,3}$/.test(n??'')&&Number(n)<=500?
      {kind:'assigned' as const,count:Number(n)}:null;
  return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance team-suite-wide">
    {command?<EnterpriseSuite360
      initialSection={initialSection}
      sharedDecision={sharedDecision}
      quickCourses={courses}
      development={development}
      developmentNotice={developmentNotice}
      coursesEnabled={coursesEnabled}
      operationNotice={operationNotice}
      data={command}
      currentMonth={currentMonth}
      evidenceTimeline={evidenceTimeline!}
      intelligence={enterpriseIntelligence(command)}
      capabilities={{
        prisma,
        shared:prisma&&sharing,
        growth,
        succession:['owner','admin'].includes(session.own.role),
        talent:['owner','admin'].includes(session.own.role)&&process.env.TALENT_ENABLED==='1',
        business:['owner','admin'].includes(session.own.role),
        performance:process.env.GARCILOGA_PERFORMANCE_REVIEWS==='1',
      }}
    />:<header className="gx-heading" role="status"><h1>Suite empresarial 360</h1><p>No fue posible consultar los datos autorizados de esta organización. No se muestran indicadores estimados.</p></header>}
  </main></LocalizedContent>;
}
