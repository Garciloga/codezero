import LocalizedServer from "../../../../components/localization/server";
import {serverTranslator} from "../../../../../lib/localization/server";
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {analyticsOrganizations,prismaAnalyticsEnabled} from '../../../../../lib/detroid/prisma-analytics-server';
import {readTeamDecisionMapPreview,teamDecisionMapPreviewEnabled} from '../../../../../lib/detroid/team-decision-map-server';
import {corporateManagementSession,corporateTeamDecisionMapEnabled} from '../../../../../lib/detroid/enterprise/management-server';
import {individualTeamMapEnabled,sharedSeasonList,readSharedSeasonMap} from '../../../../../lib/prisma-evolution/narrative/team-sharing-server';
import TeamDecisionMap from '../../../../components/prisma-team-decision-map/team-decision-map';
import Shell from '../../shell';
import {analyticsParams} from '../../params';

export const dynamic='force-dynamic';
export const metadata={title:'Mapa de decisiones del equipo · Prisma · Garciloga',
  robots:{index:false,follow:false}};

export default async function Page({searchParams}:{
 searchParams:Promise<Record<string,string|string[]|undefined>>;
}){
  const t=await serverTranslator();
 if(!prismaAnalyticsEnabled())notFound();
 const query=await searchParams;
 const params=analyticsParams(query,['empresa','equipo','actividad','integrante','intento']);
 if(!params)notFound();
 const organizations=await analyticsOrganizations();
 if(!organizations)redirect('/login');
 const sharedLab=query.equipo!==undefined||query.actividad!==undefined;
 const individual=query.integrante!==undefined&&!sharedLab;
 const org=params.org??(sharedLab||individual?null:organizations.find(o=>o.team)?.id??null);
 if(!org||!organizations.some(o=>o.id===org&&o.team))notFound();

 if(individual){
  if(!individualTeamMapEnabled())notFound();
  const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const member=query.integrante,attempt=query.intento;
  if(typeof member!=='string'||!UUID.test(member)||
     (attempt!==undefined&&(typeof attempt!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(attempt))))
    notFound();
  try{
   if(attempt){
    const snapshot=await readSharedSeasonMap(org,member,attempt);
    return <LocalizedServer><Shell title="Trayectoria individual en Prisma"
      subtitle={t("Únicamente decisiones jugadas que el integrante autorizó compartir con esta empresa.")}
      orgs={organizations} org={org} level="team">
      <p><Link href={'/analytics/prisma/equipo/decisiones?'+new URLSearchParams({empresa:org,integrante:member})}>Ver otros recorridos compartidos</Link></p>
      <TeamDecisionMap snapshot={snapshot}/>
    </Shell></LocalizedServer>;
   }
   const list=await sharedSeasonList(org,member);
   return <LocalizedServer><Shell title="Recorridos compartidos de Prisma"
     subtitle={t("Solo los intentos autorizados expresamente por este integrante. No se presentan rutas futuras.")}
     orgs={organizations} org={org} level="team">
     {list.length?<section aria-label="Intentos compartidos"><p>Elige un intento compartido:</p>
       <ul>{list.map((a,i)=><li key={a.id}>
        <Link href={'/analytics/prisma/equipo/decisiones?'+new URLSearchParams({empresa:org,integrante:member,intento:a.id})}>
         Recorrido {i+1} · actualizado {a.updatedAt.slice(0,10)}
        </Link></li>)}</ul>
      </section>:
      <p>Este integrante no ha compartido recorridos individuales con tu organización.</p>}
   </Shell></LocalizedServer>;
  }catch(e){
   if(e instanceof Error&&e.message==='NOT_FOUND')notFound();
   throw e;
  }
 }

 if(sharedLab){
  if(query.intento!==undefined||!corporateTeamDecisionMapEnabled())notFound();
  const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const teamId=query.equipo,assignmentId=query.actividad,memberId=query.integrante;
  if(typeof teamId!=='string'||!UUID.test(teamId)||
    typeof memberId!=='string'||!UUID.test(memberId)||
    typeof assignmentId!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(assignmentId))
    notFound();
  const s=await corporateManagementSession();
  if(!s)redirect('/login');
  let snapshot;
  try{snapshot=await s.decisionMap(org,teamId,assignmentId,memberId);}
  catch(e){if(e instanceof Error&&e.message==='NOT_FOUND')notFound();throw e;}
  return <LocalizedServer><Shell title="Aportaciones de la simulación compartida"
    subtitle={t("Solo decisiones de esta persona en la asignación corporativa, con alternativas anónimas.")}
    orgs={organizations} org={org} level="team">
    <TeamDecisionMap snapshot={snapshot}/>
  </Shell></LocalizedServer>;
 }

 if(query.intento!==undefined||!teamDecisionMapPreviewEnabled())notFound();
 const result=await readTeamDecisionMapPreview(org);
 if(result.kind==='unauthenticated')redirect('/login');
 if(result.kind!=='ready')notFound();
 return <LocalizedServer><Shell title="Mapa de decisiones del equipo"
   subtitle={t("Ejemplo ficticio de la trayectoria planificada, sin datos personales reales.")}
   orgs={organizations} org={org} level="team">
   <TeamDecisionMap snapshot={result.snapshot}/>
 </Shell></LocalizedServer>;
}
