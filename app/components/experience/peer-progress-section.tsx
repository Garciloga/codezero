import LocalizedServer from "../localization/server";
import {createServerSupabase,getServerUser} from '../../../lib/supabase-server';
import styles from './team-sharing.module.css';
import {isUuid} from '../../../lib/workspace-sandbox';

type Card={user_id:string;progress_percent:number|null;has_photo:boolean};
/** Server-only team sharing. Never fetches profiles, Prisma nodes, or learning evidence. */
export default async function PeerProgressSection({organizationId}:{organizationId:string|null}){
 if(!organizationId||!isUuid(organizationId))return null;
 const {data:{user}}=await getServerUser();if(!user)return null;
 const db=await createServerSupabase();
 const member=await db.from('organization_team_members').select('team_id')
   .eq('organization_id',organizationId).eq('user_id',user.id);
 if(member.error||!member.data?.length)return null;
 const ids=[...new Set(member.data.map(m=>m.team_id))];
 const teams=await db.from('organization_teams').select('id,name,peer_progress_visible')
   .eq('organization_id',organizationId).in('id',ids).eq('peer_progress_visible',true);
 if(teams.error||!teams.data?.length)return null;
 const summaries=await Promise.all(teams.data.map(async team=>{
   const r=await db.rpc('team_peer_progress',{p_org:organizationId,p_team:team.id});
   return {team,cards:r.error?null:(r.data as Card[]|null)};
 }));
 return <LocalizedServer><section className={"gx-peer-section "+styles.peers} aria-labelledby="gx-peer-title">
   <header><p className="gx-experience-label">COMPARTIDO POR TU EQUIPO</p>
   <h2 id="gx-peer-title">Progreso de mis compañeros</h2>
   <p>Solo fotos y porcentajes autorizados. Las decisiones, respuestas, evidencias y árboles de Prisma son privados.</p></header>
   {summaries.map(({team,cards})=><section key={team.id} className="gx-peer-team" aria-label={team.name}>
     <h3 translate="no">{team.name}</h3>
     {cards===null?<p role="status">No se pudo consultar este equipo.</p>:
       cards.length===0?<p>No hay tarjetas compartidas de otros integrantes.</p>:
       <div className={"gx-peer-grid "+styles.cards}>{cards.map(card=>{
         const valid=typeof card.progress_percent==='number'&&Number.isFinite(card.progress_percent)&&card.progress_percent>=0&&card.progress_percent<=100;
         const photo='/api/teams/peer-progress/photo?'+new URLSearchParams({
           organization_id:organizationId,team_id:team.id,user_id:card.user_id,
         }).toString();
         return <article key={card.user_id} className={"gx-peer-card "+styles.card} aria-label="Progreso de integrante del equipo">
           {card.has_photo?<img alt="Foto de integrante" src={photo} loading="lazy" width={64} height={64} referrerPolicy="no-referrer"/>:
             <span className={"gx-peer-photo-placeholder "+styles.placeholder} role="img" aria-label="Foto no disponible"/>}
           <strong>{valid?card.progress_percent+'%':'—'}</strong>
         </article>;
       })}</div>}
   </section>)}
 </section></LocalizedServer>;
}

