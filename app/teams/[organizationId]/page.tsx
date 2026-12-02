import {Suspense} from 'react';
import {requireOrganization} from '../../../lib/organization-server';
import {isPlatformInternalOrganization} from '../../../lib/platform-internal-server';
import {createAdminSupabase} from '../../../lib/admin';
import {controllablePeerTeams} from '../../../lib/team-peer-visibility-server';
import LocalizedContent from '../../components/localization/server';
import OrbitTeamHub from '../../components/experience/orbit-team-hub';
import TeamPeerVisibilityControl from '../../components/experience/team-peer-visibility-control';
import PeerProgressSection from '../../components/experience/peer-progress-section';
import PresenceReport from '../../components/presence-report';
import Link from 'next/link';
import {createServerSupabase} from '../../../lib/supabase-server';
import {service360Route} from '../../../lib/service360/access';
import {prismaV2TeamEnabled} from '../../../lib/prisma-engine-v2/team-server';
import styles from '../../components/orbit-surface.module.css';
import "../../design-system/tokens.css";
import "../../design-system/app-components.css";

/** Stable historical URL now hosts the module; child tools keep their routes. */
export default async function TeamHome({params,searchParams}:{
 params:Promise<{organizationId:string}>;searchParams:Promise<{result?:string;presencia?:string}>;
}){
 const {organizationId}=await params;
 const d=await requireOrganization(organizationId,['owner','admin','manager','supervisor','learner']);
 const internal=await isPlatformInternalOrganization(organizationId);
 const {data:priorFree}=await createAdminSupabase().from('free_organizations')
  .select('id').eq('id',organizationId).eq('upgraded_organization_id',organizationId).maybeSingle();
 const query=await searchParams;
 const presenceDays=[7,30,90].includes(Number(query.presencia))?Number(query.presencia):30;
 const own=d.people.find(person=>person.user_id===d.user.id);
 const management=['owner','admin','manager','supervisor'].includes(d.own.role);
 let sharing:Awaited<ReturnType<typeof controllablePeerTeams>>=[];
 if(management){try{sharing=await controllablePeerTeams(d,organizationId);}catch{/* Unavailable controls never grant access. */}}
 const controls=management?<section className={styles.panel} aria-label="Visibilidad entre compañeros">
  {sharing.length?<TeamPeerVisibilityControl key={d.user.id+':'+organizationId} organizationId={organizationId} options={sharing}/>:<p role="status">No hay controles de visibilidad disponibles para mostrar.</p>}
 </section>:null;
 return <LocalizedContent><OrbitTeamHub organizationId={organizationId} organizationName={d.organization.name} role={d.own.role}
  own={own?{percent:own.percent,total:own.total,completed:own.completed,pending:own.pending}:null}
  result={typeof query.result==='string'?query.result:undefined} controls={controls}
  heroActions={management?<><Link prefetch={false} className="btn" href={`/teams/${organizationId}/ampliar`}>{internal?'Acceso interno completo':'Ampliar plan y módulos'}</Link><Link prefetch={false} className="btn secondary" href={`/teams/${organizationId}/suite-360`}>Abrir Suite empresarial 360</Link><Link prefetch={false} className="btn secondary" href={`/teams/${organizationId}/suite-360?vista=misiones`}>Misión empresarial · datos reales</Link><Link prefetch={false} className="btn secondary" href={`/teams/${organizationId}/insights`}>Ver recomendaciones de desarrollo</Link>{prismaV2TeamEnabled()&&<Link prefetch={false} className="btn secondary" href={`/teams/${organizationId}/simulador-prisma`}>Simulaciones compartidas · Prisma</Link>}</>:undefined}
  peers={<Suspense fallback={<p role="status">Consultando tarjetas autorizadas…</p>}><PeerProgressSection organizationId={organizationId}/></Suspense>}/>
  {internal&&<div className={"wrap "+styles.hubNotice}>
  <div className="card"><h2>Garciloga · Organización interna Enterprise</h2>
   <p>Acceso sin cargo de Stripe y sin límites comerciales de personal. Las capacidades de cada integrante respetan sus roles y permisos.</p>
   <Link className="btn" href={`/teams/${organizationId}/ampliar`}>Abrir mi suite Enterprise interna</Link>
   {' '}<Link className="btn secondary" href={`/asistencia?empresa=${organizationId}`}>Asistencia empresarial</Link>
  </div>
 </div>}
  
  {!internal&&<Suspense fallback={null}><Service360Entry organizationId={organizationId}/></Suspense>}
  {priorFree&&<div className={"wrap "+styles.hubHistory}>
   <Link className="btn secondary" href={`/organizations/free/${organizationId}/work`}>Consultar historial Clock In y Time Off del periodo gratuito</Link>
  </div>}
  {['owner','admin'].includes(d.own.role)&&<div className={"wrap "+styles.hubPeriod}><nav aria-label="Periodo de conexión" className={styles.periodNav}>{[7,30,90].map(days=><Link className="btn secondary" prefetch={false} key={days} href={"/teams/"+organizationId+"?presencia="+days} aria-current={days===presenceDays?"page":undefined}>{days} días</Link>)}</nav><PresenceReport actorId={d.user.id} organizationId={organizationId} days={presenceDays}/></div>}
  </LocalizedContent>;
}


async function Service360Entry({organizationId}:{organizationId:string}){
 const {data}=await (await createServerSupabase()).rpc('service360_access',{p_org:organizationId});
 if(data?.read!==true)return null;
 return <div className={"wrap "+styles.hubHistory}><Link className="btn secondary" prefetch={false}
  href={service360Route(organizationId)} translate="no">Garciloga Service 360°</Link></div>;
}
