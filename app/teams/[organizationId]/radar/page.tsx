import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {organizationView} from '../../../../lib/organization-server';
import {readWorkspacePages} from '../../../../lib/workspace-pages';
import {COMPETENCIES,competencyProfile,type CompetencyEvidence,type CompetencyKey,type JobProfile} from '../../../../lib/competency-matrix';
import {RADAR_MIN_GROUP,teamRadar} from '../../../../lib/differentiators-core.mjs';
import { Button, Select } from "../../../ui";
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";
export const dynamic='force-dynamic';
const MANAGERS=['owner','admin','manager','supervisor'];

/** 4.5 Team Radar: training needs per competency for the people a manager can see. Aggregates only. */
export default async function TeamRadar({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{team?:string}>}){
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const d=await organizationView(org,MANAGERS);if(!d||!MANAGERS.includes(d.own.role))redirect('/dashboard');
 const {team}=await searchParams,teamId=isUuid(team)?team:null;
 const [history,profiles,positions,teams,members]=await Promise.all([
  readWorkspacePages<CompetencyEvidence>((a,b)=>d.supabase.from('learning_evidence_history').select('*').eq('organization_id',org).order('observed_at').order('id').range(a,b)),
  readWorkspacePages<JobProfile>((a,b)=>d.supabase.from('learning_job_profiles').select('position_key,version,weights,expected').order('version',{ascending:false}).order('position_key').range(a,b)),
  d.supabase.from('organization_memberships').select('user_id,learning_position_key,member_kind').eq('organization_id',org).eq('active',true),
  d.supabase.from('organization_teams').select('id,name').eq('organization_id',org).order('name'),
  teamId?d.supabase.from('organization_team_members').select('user_id').eq('organization_id',org).eq('team_id',teamId):Promise.resolve({data:null,error:null}),
 ]);
 if(history.error||profiles.error||positions.error||teams.error||members.error)throw Error('TEAM_RADAR_UNAVAILABLE');
 const inTeam=members.data?new Set(members.data.map(m=>m.user_id)):null;
 // Partners (B3.7) are external: they never count toward internal team needs.
 const pos=new Map((positions.data??[]).filter(p=>p.member_kind!=='partner').map(p=>[p.user_id,p.learning_position_key as string|null]));
 const people=d.people.filter(p=>p.user_id!==d.user.id&&(!inTeam||inTeam.has(p.user_id))).flatMap(p=>{
  const profile=(profiles.data??[]).find(x=>x.position_key===pos.get(p.user_id))??null;if(!profile)return [];
  const gaps=competencyProfile((history.data??[]).filter(e=>e.user_id===p.user_id),profile).competencies.filter(c=>c.expected!==null&&c.level<c.expected).map(c=>c.key);
  return [{gaps}];
 });
 const radar=teamRadar(people);
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance team-radar"><header className="gx-heading"><p className="gx-eyebrow">{d.organization.name} · Team Radar</p><h1>Necesidades formativas del equipo</h1>
  <p>Cuántas personas con puesto configurado aún no alcanzan el nivel validado esperado en cada competencia. Solo se muestran totales de grupos de {RADAR_MIN_GROUP} o más personas, sin nombres ni ranking, y no se usan resultados de simulaciones.</p></header>
  <form method="get" className="card gds-toolbar" role="search"><Select label="Equipo" name="team" defaultValue={teamId??''} options={[{ id: "", label: "Todas las personas que puedes ver" }, ...(teams.data??[]).map((t) => ({ id: String(t.id), label: String(t.name) }))]} /><Button variant="secondary" type="submit">Ver</Button></form>
  {radar.visible?<section className="card"><h2>{radar.size} personas consideradas</h2>{radar.needs.length?<div className="vivo-table-scroll" tabIndex={0} role="region" aria-label="Necesidades por competencia"><table><thead><tr><th scope="col">Competencia</th><th scope="col">Personas con brecha</th><th scope="col">Porcentaje</th></tr></thead><tbody>
   {radar.needs.map(n=><tr key={n.key}><th scope="row">{COMPETENCIES[n.key as CompetencyKey]??n.key}</th><td>{n.count}</td><td>{n.share}%</td></tr>)}</tbody></table></div>:<p>Nadie tiene brechas frente a su perfil de puesto.</p>}
   <div className="gds-app-actions"><p className="muted">Siguiente paso sugerido: crea un plan de formación para la competencia con más brecha.</p><Link className="btn secondary" href={`/teams/${org}/plans`}>Planes de formación</Link></div></section>
  :<section className="card" role="status"><h2>Grupo demasiado pequeño</h2><p>Hay {radar.size} personas con puesto configurado en esta selección. Para proteger la privacidad, el radar se muestra a partir de {RADAR_MIN_GROUP}.</p></section>}
  <nav className="team-governance-nav" aria-label="Navegación"><Link href={`/teams/${org}/skills`}>Volver a habilidades</Link></nav>
 </main></LocalizedContent>;
}
