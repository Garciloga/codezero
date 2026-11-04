import {notFound} from 'next/navigation';
import {requireOrganization} from '../../../../lib/organization-server';
import {loadOrganizationCommand} from '../../../../lib/organization-command-server';
import {enterpriseIntelligence} from '../../../../lib/enterprise-intelligence';
import {loadEnterpriseEvidenceTimeline} from '../../../../lib/enterprise-evidence-timeline-server';
import {workspaceEnabled} from '../../../../lib/workspace-sandbox';
import LocalizedContent from '../../../components/localization/server';
import EnterpriseSuite360,{type EnterpriseSuiteSection} from '../../../components/enterprise/enterprise-suite-360';

export const dynamic='force-dynamic';
export const metadata={title:'Suite empresarial 360 · Garciloga',robots:{index:false,follow:false}};
const LEADERS=['owner','admin','manager','supervisor'];

/** Production only. All data originate from the already-scoped organization command. */
export default async function EnterpriseSuitePage({params,searchParams}:{
  params:Promise<{organizationId:string}>;
  searchParams:Promise<{vista?:string}>;
}){
  const {organizationId:org}=await params;
  const {vista}=await searchParams;
  const authorizedViews:EnterpriseSuiteSection[]=['resumen','personas','competencias','red','decisiones','evolucion','estrategia','operacion','informe'];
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
  return <LocalizedContent><main className="wrap" style={{maxWidth:1600,paddingBlock:24}}>
    {command?<EnterpriseSuite360
      initialSection={initialSection}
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
      }}
    />:<section className="card" role="status">
      <h1>Suite empresarial 360</h1>
      <p>No fue posible consultar los datos autorizados de esta organización. No se muestran indicadores estimados.</p>
    </section>}
  </main></LocalizedContent>;
}
