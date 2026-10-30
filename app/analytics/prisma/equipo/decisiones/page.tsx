import {notFound,redirect} from 'next/navigation';
import {analyticsOrganizations,prismaAnalyticsEnabled} from '../../../../../lib/detroid/prisma-analytics-server';
import {readTeamDecisionMapPreview,teamDecisionMapPreviewEnabled} from '../../../../../lib/detroid/team-decision-map-server';
import {corporateManagementSession,corporateTeamDecisionMapEnabled} from '../../../../../lib/detroid/enterprise/management-server';
import TeamDecisionMap from '../../../../components/prisma-team-decision-map/team-decision-map';
import Shell from '../../shell';
import {analyticsParams} from '../../params';

export const dynamic='force-dynamic';
export const metadata={
  title:'Mapa de decisiones del equipo · Prisma · Garciloga',
  robots:{index:false,follow:false},
};

/** Private, no-store manager view. Defaults to synthetic demo only. */
export default async function Page({searchParams}:{
  searchParams:Promise<Record<string,string|string[]|undefined>>;
}){
  if(!prismaAnalyticsEnabled())notFound();
  const query=await searchParams;
  const params=analyticsParams(query,['empresa','equipo','actividad','integrante']);
  if(!params)notFound();
  const organizations=await analyticsOrganizations();
  if(!organizations)redirect('/login');
  const corporate=['equipo','actividad','integrante'].some(key=>query[key]!==undefined);
  const organizationId=params.org??(corporate?null:organizations.find(org=>org.team)?.id??null);
  if(!organizationId||!organizations.some(org=>org.id===organizationId&&org.team))notFound();
  if(corporate){
    if(!corporateTeamDecisionMapEnabled())notFound();
    const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
    const teamId=query.equipo,assignmentId=query.actividad,memberId=query.integrante;
    if(typeof teamId!=='string'||!uuid.test(teamId)||typeof memberId!=='string'||
       !uuid.test(memberId)||typeof assignmentId!=='string'||
       !/^[A-Za-z0-9_-]{1,100}$/.test(assignmentId))notFound();
    const session=await corporateManagementSession();
    if(!session)redirect('/login');
    let snapshot;
    try{
      snapshot=await session.decisionMap(organizationId,teamId,assignmentId,memberId);
    }catch(error){
      if(error instanceof Error&&error.message==='NOT_FOUND')notFound();
      throw error;
    }
    return <Shell title="Decisiones del colaborador · Laboratorio Prisma"
      subtitle="Solo aportaciones registradas en una simulación compartida, con alternativas anónimas."
      orgs={organizations} org={organizationId} level="team">
      <TeamDecisionMap snapshot={snapshot}/>
    </Shell>;
  }
  if(!teamDecisionMapPreviewEnabled())notFound();
  const result=await readTeamDecisionMapPreview(organizationId);
  if(result.kind==='unauthenticated')redirect('/login');
  if(result.kind!=='ready')notFound();
  return <Shell title="Mapa de decisiones del equipo"
    subtitle="Vista del recorrido completo planificado, con datos ficticios y sin historiales personales reales."
    orgs={organizations} org={organizationId} level="team">
    <TeamDecisionMap snapshot={result.snapshot}/>
  </Shell>;
}
