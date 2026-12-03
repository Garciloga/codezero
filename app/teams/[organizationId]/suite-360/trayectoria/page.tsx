import 'server-only';
import {notFound} from 'next/navigation';
import Link from 'next/link';
import {requireOrganization} from '../../../../../lib/organization-server';
import {loadOrganizationCommand} from '../../../../../lib/organization-command-server';
import {workspaceEnabled,isUuid} from '../../../../../lib/workspace-sandbox';
// Load the share manager only after validating URL and workspace gates; the heavy
// PRISMA narrative must not enter the Teams localization dictionary.
import {projectRecordedPositionPortfolio,POSITION_TRACE_MAX_ATTEMPTS} from '../../../../../lib/enterprise-position-trajectory';
import LocalizedContent from '../../../../components/localization/server';
import EnterprisePositionTrajectory from '../../../../components/enterprise/enterprise-position-trajectory';
import "../../../../design-system/tokens.css";
import "../../../../design-system/app-components.css";
import "../../team-governance.css";

export const dynamic='force-dynamic';
export const metadata={
 title:'Trayectoria real por posición · PRISMA · Garciloga',
 description:'Historial de decisiones PRISMA compartidas voluntariamente, efectos observados y competencias verificadas de una persona autorizada.',
 robots:{index:false,follow:false},
};
const LEADERS=['owner','admin','manager','supervisor'];

/**
 * An organization / member selector is never an authorization claim.
 * Every attempt is loaded only through the existing sharing and consent RPC.
 * This route cannot retrieve unpublished position-simulation drafts.
 */
export default async function PositionTrajectoryPage({
 params,searchParams,
}:{
 params:Promise<{organizationId:string}>;
 searchParams:Promise<{integrante?:string}>;
}){
 const {organizationId:org}=await params,{integrante:memberId}=await searchParams;
 if(!workspaceEnabled()||!isUuid(org)||typeof memberId!=='string'||!isUuid(memberId))notFound();
 const {individualTeamMapEnabled,sharedSeasonList,readSharedSeasonMap}=await import('../../../../../lib/prisma-evolution/narrative/team-sharing-server');
 if(!individualTeamMapEnabled())notFound();
 const session=await requireOrganization(org,LEADERS);
 const command=await loadOrganizationCommand(session,'all').catch(()=>null);
 const member=command?.people.find(p=>p.id===memberId&&
   typeof p.href==='string'&&p.href.startsWith('/teams/'+encodeURIComponent(org)+'/person/'));
 if(!member||!command)notFound();
 const shared=await sharedSeasonList(org,member.id);
 // Bound the entire sensitive response, not just the number of rendered cards.
 const selected=shared.slice(0,POSITION_TRACE_MAX_ATTEMPTS);
 const attempts=await Promise.all(selected.map(async row=>({
   id:row.id,
   updatedAt:row.updatedAt,
   snapshot:await readSharedSeasonMap(org,member.id,row.id),
 })));
 const portfolio=projectRecordedPositionPortfolio(attempts,shared.length);
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance team-suite-wide">
   <EnterprisePositionTrajectory
     organizationId={org}
     member={{
       id:member.id,name:member.name,position:member.position,
       learningRoute:member.learningRoute??null,goal:member.targetTitle??null,
       percent:member.percent,href:member.href!,
       skills:(member.skills??[]).filter(s=>s.count>=3&&Number.isInteger(s.level)&&s.level>=1&&s.level<=4)
         .map(s=>({key:s.key,name:s.name,level:s.level,expected:s.expected,count:s.count})),
       skillAvailable:member.skills!==null,
     }}
     portfolio={portfolio}
     snapshots={attempts.map(a=>({attemptId:a.id,snapshot:a.snapshot}))}
   />
   <nav className="team-governance-nav" aria-label="Navegación"><Link prefetch={false} href={'/teams/'+encodeURIComponent(org)+'/suite-360?vista=decisiones'}>
     Volver a la Suite Empresarial 360
   </Link></nav>
 </main></LocalizedContent>;
}
