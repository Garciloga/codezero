import LocalizedServer from "../../../../components/localization/server";
import {serverTranslator} from "../../../../../lib/localization/server";
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {analyticsOrganizations,prismaAnalyticsEnabled,readAuthorizedTeamMember}
 from '../../../../../lib/detroid/prisma-analytics-server';
import {individualTeamMapEnabled,sharedSeasonList,readSharedSeasonMap}
 from '../../../../../lib/prisma-evolution/narrative/team-sharing-server';
import TeamMemberProfile from '../../../../components/prisma-analytics/team-member-profile';
import Shell from '../../shell';
import {analyticsParams} from '../../params';

export const dynamic='force-dynamic';
export const metadata={
 title:'Expediente profesional del equipo · Prisma · Garciloga',
 robots:{index:false,follow:false},
};
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export default async function MemberPage({searchParams}:{
 searchParams:Promise<Record<string,string|string[]|undefined>>;
}){
  const t=await serverTranslator();
 if(!prismaAnalyticsEnabled())notFound();
 const query=await searchParams;
 const parsed=analyticsParams(query,['empresa','integrante']);
 const member=query.integrante;
 if(!parsed?.org||typeof member!=='string'||!UUID.test(member))notFound();
 const orgs=await analyticsOrganizations();
 if(!orgs)redirect('/login');
 if(!orgs.some(o=>o.id===parsed.org&&o.team))notFound();
 const profile=await readAuthorizedTeamMember(parsed.org,member);
 if(!profile)redirect('/login');
 if('forbidden' in profile)notFound();
 const available=individualTeamMapEnabled();
 let shared:{id:string;updatedAt:string}[]=[];
 let map=null;
 try{
  if(available){
   shared=await sharedSeasonList(parsed.org,member);
   if(shared.length)map=await readSharedSeasonMap(parsed.org,member,shared[0].id);
  }
 }catch(error){
  if(error instanceof Error&&error.message==='NOT_FOUND')notFound();
  throw error;
 }
 return <LocalizedServer><Shell title={profile.data.displayName+' · Expediente 360'}
  subtitle={t("Vista individual de aprendizaje para su Team Leader, con mapas de calor y decisiones compartidas voluntariamente.")}
  orgs={orgs} org={parsed.org} level="team">
  <p><Link prefetch={false} href={'/analytics/prisma/equipo?empresa='+encodeURIComponent(parsed.org)}>
   Volver a mi equipo</Link></p>
  <TeamMemberProfile data={profile.data} organizationId={parsed.org}
   role={profile.role} positionKey={profile.positionKey}
   sharingAvailable={available} shared={shared} sharedMap={map}/>
 </Shell></LocalizedServer>;
}
