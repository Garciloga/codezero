import LocalizedServer from "../../../components/localization/server";
import {serverTranslator} from "../../../../lib/localization/server";
import {notFound,redirect} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {SKILL_ENDORSEMENT_TAGS} from '../../../../lib/orbit-skill-endorsements';
import {orbitPeerEndorsementsEnabled} from '../../../../lib/orbit-peer-feature';
import {KUDOS_STATUS} from '../../../../lib/orbit-kudos';
import {loadKudos} from '../../../../lib/orbit-kudos-server';
import {KudosSections} from './kudos-section';
import { Button, Checkbox, Select } from "../../../ui";
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";

export const dynamic='force-dynamic';
type TeamMember={team_id:string;user_id:string};
type Member={user_id:string;display_name:string;active:boolean};

export default async function Endorsements({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{status?:string}>}){
  const t=await serverTranslator();
 const {organizationId:org}=await params,q=await searchParams;
 if(!orbitPeerEndorsementsEnabled()||!isUuid(org))notFound();
 const ctx=await workspaceUser();if(!ctx)redirect('/login');
 const admin=createAdminSupabase();
 // This filter MUST precede every administrative read of peers.
 const [membership,orgData]=await Promise.all([
  admin.from('organization_memberships').select('user_id,role').eq('organization_id',org).eq('user_id',ctx.user.id).eq('active',true).maybeSingle(),
  admin.from('organizations').select('id').eq('id',org).eq('active',true).maybeSingle(),
 ]);
 if(membership.error||!membership.data||orgData.error||!orgData.data)notFound();
 const mine=await admin.from('organization_team_members').select('team_id,user_id').eq('organization_id',org).eq('user_id',ctx.user.id);
 if(mine.error)return <LocalizedServer><main className="wrap team-development-page gx-page gds-app team-governance"><header className="gx-heading"><h1>Reconocimientos</h1></header><p role="status">No se pudo comprobar tu equipo.</p></main></LocalizedServer>;
 const ids=[...new Set((mine.data??[]).map(x=>x.team_id))];
 // Sin equipo no hay respaldos por habilidad, pero los kudos son entre personas de la empresa.
 const hasTeam=ids.length>0,kudos=await loadKudos(admin,org,ctx.user.id,String(membership.data.role),ids);
 const [members,consents,self,summary,teams]=await Promise.all([
  hasTeam?admin.from('organization_team_members').select('team_id,user_id').eq('organization_id',org).in('team_id',ids):Promise.resolve({data:[] as TeamMember[],error:null}),
  admin.from('orbit_skill_endorsement_consent').select('user_id,enabled').eq('organization_id',org).eq('enabled',true),
  admin.from('orbit_skill_endorsement_consent').select('enabled').eq('organization_id',org).eq('user_id',ctx.user.id).maybeSingle(),
  admin.rpc('orbit_my_skill_endorsements',{p_org:org,p_actor:ctx.user.id}),
  hasTeam?admin.from('organization_teams').select('id,name').eq('organization_id',org).in('id',ids):Promise.resolve({data:[] as {id:string;name:string}[],error:null}),
 ]);
 const notReady=Boolean(members.error||consents.error||self.error||summary.error||teams.error);
 if(notReady)return <LocalizedServer><main className="wrap team-development-page gx-page gds-app team-governance"><header className="gx-heading"><h1>Reconocimientos entre compañeros</h1></header><p role="status">El módulo está preparado, pero la migración segura de reconocimientos aún no está disponible. No se ha modificado ningún dato.</p><nav className="team-governance-nav" aria-label="Navegación"><Link prefetch={false} href="/inicio">Volver a Inicio</Link></nav></main></LocalizedServer>;
 const membersData=(members.data??[]) as TeamMember[];
 const opted=new Set((consents.data??[]).map(x=>x.user_id));
 const peers=membersData.filter(m=>m.user_id!==ctx.user.id&&opted.has(m.user_id));
 const peerIds=[...new Set(peers.map(x=>x.user_id))];
 const profiles=peerIds.length?await admin.from('organization_memberships').select('user_id,display_name,active').eq('organization_id',org).eq('active',true).in('user_id',peerIds):{data:[] as Member[],error:null};
 if(profiles.error)return <LocalizedServer><main className="wrap team-development-page gx-page gds-app team-governance"><header className="gx-heading"><h1>Reconocimientos</h1></header><p role="status">No fue posible cargar las personas de tu equipo.</p></main></LocalizedServer>;
 const people=new Map(((profiles.data??[]) as Member[]).map(x=>[x.user_id,x.display_name]));
 const visible=peers.filter(p=>people.has(p.user_id));
 const teamNames=new Map((teams.data??[]).map(x=>[x.id,x.name]));
 const counts=new Map(((summary.data??[]) as {skill:string;endorsements:number}[]).map(x=>[x.skill,x.endorsements]));
 return <LocalizedServer><main className="wrap team-development-page gx-page gds-app team-governance team-endorsements" data-orbit-peer-endorsements>
  <header className="gx-heading"><h1>Reconocimientos profesionales</h1><p>Reconoce conductas de trabajo con etiquetas positivas y consentimiento explícito. Un respaldo no certifica una competencia.</p></header>
  {q.status&&KUDOS_STATUS[q.status]?<p role={KUDOS_STATUS[q.status].ok?'status':'alert'}>{KUDOS_STATUS[q.status].text}</p>:q.status&&<p role="status">{q.status==='saved'?'Preferencia actualizada.':q.status==='sent'?'Reconocimiento registrado.':q.status==='existing'?'Ya habías reconocido esa habilidad en este equipo.':'No se pudo realizar la operación; verifica permisos y consentimiento.'}</p>}
  <section className="card"><h2>Mi privacidad</h2><p>Los respaldos recibidos solo se muestran en tu resumen privado. Puedes desactivar la participación y eliminar los respaldos recibidos. Los kudos que ya recibiste los sigues viendo tú, pero dejan de mostrarse a tu equipo.</p>
   <form action="/api/teams/endorsements" method="post" className="gds-stack-form"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="consent"/>
    <Checkbox defaultSelected={Boolean(self.data?.enabled)} name="enabled" value="yes">Acepto recibir reconocimientos de mis compañeros de equipo y kudos de personas de mi empresa.</Checkbox>
    <Button variant="secondary" type="submit">Guardar consentimiento</Button>
   </form>
  </section>
  <section className="card"><h2>Mis reconocimientos recibidos</h2>
   <div className="gx-dashboard-metrics">{SKILL_ENDORSEMENT_TAGS.map(tag=><div key={tag.key} className="gx-dashboard-metric"><strong>{counts.get(tag.key)??0}</strong><span>{tag.label}</span></div>)}</div>
   <p>Estas cantidades no se suman a tu avance académico ni a tu certificación.</p>
  </section>
  <section className="card"><h2>Reconocer a mis compañeros</h2>
   {!hasTeam?<p>Para reconocer competencias necesitas pertenecer a un equipo dentro de tu empresa.</p>:visible.length===0?<p>Actualmente no hay compañeros de tus equipos que hayan activado su participación.</p>:
    <div className="gds-card-grid">
     {visible.map(p=><form key={p.team_id+':'+p.user_id} action="/api/teams/endorsements" method="post" className="card gds-stack-form">
      <h3 translate="no">{people.get(p.user_id)}</h3><p translate="no">{teamNames.get(p.team_id)??t('Tu equipo')}</p>
      <input type="hidden" name="action" value="give"/><input type="hidden" name="organization_id" value={org}/>
      <input type="hidden" name="team_id" value={p.team_id}/><input type="hidden" name="subject_id" value={p.user_id}/>
      <Select label="Habilidad observada" name="skill" mark="required" options={[...SKILL_ENDORSEMENT_TAGS.map((tag) => ({ id: String(tag.key), label: t(String(tag.label)) }))]} />
      <Button type="submit">Dar reconocimiento</Button>
     </form>)}
    </div>}
  </section>
  <KudosSections org={org} view={kudos} hasTeam={hasTeam}/>
  <nav className="team-governance-nav" aria-label="Navegación"><Link prefetch={false} href="/inicio">Regresar a Inicio</Link></nav>
 </main></LocalizedServer>;
}
