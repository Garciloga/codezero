import {notFound,redirect} from 'next/navigation';
import {analyticsOrganizations} from '../../../../../lib/detroid/prisma-analytics-server';
import {readTeamDecisionMapPreview,teamDecisionMapPreviewEnabled} from '../../../../../lib/detroid/team-decision-map-server';
import TeamDecisionMap from '../../../../components/prisma-team-decision-map/team-decision-map';
import Shell from '../../shell';
import {analyticsParams} from '../../params';

export const dynamic='force-dynamic';
export const metadata={
  title:'Mapa de decisiones del equipo · Prisma · Garciloga',
  robots:{index:false,follow:false},
};

/** Private, role-gated synthetic preview. NEVER queries another user's attempts. */
export default async function Page({searchParams}:{
  searchParams:Promise<Record<string,string|string[]|undefined>>;
}){
  if(!teamDecisionMapPreviewEnabled())notFound();
  const params=analyticsParams(await searchParams,['empresa']);
  if(!params)notFound();
  const organizations=await analyticsOrganizations();
  if(!organizations)redirect('/login');
  const organizationId=params.org??organizations.find(org=>org.team)?.id??null;
  if(!organizationId)notFound();
  const result=await readTeamDecisionMapPreview(organizationId);
  if(result.kind==='unauthenticated')redirect('/login');
  if(result.kind!=='ready')notFound();
  return <Shell title="Mapa de decisiones del equipo" subtitle="Vista preliminar de siete meses con datos ficticios; no incluye historiales reales." orgs={organizations} org={organizationId} level="team">
    <TeamDecisionMap snapshot={result.snapshot}/>
  </Shell>;
}
