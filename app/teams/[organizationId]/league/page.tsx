import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {createAdminSupabase} from '../../../../lib/admin';
import {organizationView} from '../../../../lib/organization-server';
import {weeklyCaseForPosition} from '../../../../lib/weekly-cases';
import {Button} from '../../../ui';
import {LEAGUE_MIN_TEAM,rankTeams,weekStartMexicoCity,weeklyLeagueEnabled,type LeagueRow} from '../../../../lib/weekly-league';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";
export const dynamic='force-dynamic';

/** Reto semanal y liga por equipos: compara equipos por participación, nunca personas. */
export default async function WeeklyLeague({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{done?:string;error?:string}>}){
 const {organizationId:org}=await params;if(!isUuid(org)||!weeklyLeagueEnabled())notFound();
 const d=await organizationView(org);if(!d)redirect('/dashboard');
 const q=await searchParams,isAdmin=['owner','admin'].includes(d.own.role);
 const setting=await d.supabase.from('organization_weekly_league').select('enabled').eq('organization_id',org).maybeSingle();
 if(setting.error)throw Error('WEEKLY_LEAGUE_UNAVAILABLE');
 const enabled=Boolean(setting.data?.enabled);
 const league=enabled?await createAdminSupabase().rpc('weekly_league',{p_org:org,p_actor:d.user.id,p_week_start:weekStartMexicoCity()}):null;
 if(league?.error)throw Error('WEEKLY_LEAGUE_UNAVAILABLE');
 const teams=rankTeams((league?.data??[]) as LeagueRow[]),challenge=weeklyCaseForPosition(null);
 const toggle=(value:'1'|'0',label:string,secondary=false)=><form method="post" action="/api/teams/weekly-league"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="enabled" value={value}/><Button variant={secondary?'secondary':'primary'} type="submit">{label}</Button></form>;
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance weekly-league"><header className="gx-heading"><p className="gx-eyebrow">{d.organization.name}</p><h1>Reto semanal y liga por equipos</h1>
  <p>Cada semana se publica un caso nuevo. La liga compara equipos por el porcentaje de integrantes que completaron un caso semanal con revisión humana. No muestra nombres ni puntuaciones individuales y solo incluye equipos de {LEAGUE_MIN_TEAM} o más personas.</p></header>
  <nav className="team-governance-nav" aria-label="Navegación"><Link href={`/teams/${org}`}>Volver al equipo</Link></nav>
  {q.done&&<p role="status">{q.done==='enabled'?'Liga activada para tu organización.':'Liga desactivada.'}</p>}{q.error&&<p role="alert">{q.error==='FORBIDDEN'?'Solo owner o admin pueden cambiar la liga.':'No se pudo guardar. Inténtalo de nuevo.'}</p>}
  {challenge&&<section className="card weekly-league-challenge"><span className="pill">Reto de esta semana</span><h2>{challenge.title}</h2><p>{challenge.lesson}</p><Link prefetch={false} className="btn" href={`/weekly-cases?organization_id=${org}`}>Resolver el reto</Link></section>}
  {!enabled?<section className="card weekly-league-off"><h2>La liga no está activa</h2><p>{isAdmin?'Actívala para mostrar a tu organización la participación por equipo. Puedes desactivarla en cualquier momento; los datos de evidencia no cambian.':'Una persona owner o admin de tu organización puede activarla.'}</p>{isAdmin&&toggle('1','Activar liga')}</section>
  :<section className="card weekly-league-table"><h2>Clasificación de la semana</h2>
   {teams.length?<div className="vivo-table-scroll" tabIndex={0} role="region" aria-label="Clasificación por equipos"><table><thead><tr><th scope="col">Posición</th><th scope="col">Equipo</th><th scope="col">Participación esta semana</th><th scope="col">Participación en la temporada</th><th scope="col">Casos completados</th></tr></thead><tbody>
    {teams.map(t=><tr key={t.team_id} data-rank={t.rank}><td>{t.rank}</td><th scope="row" translate="no">{t.team_name}</th><td>{t.weekRate}% · {t.week_participants} de {t.members}</td><td>{t.seasonRate}%</td><td>{t.season_completions}</td></tr>)}</tbody></table></div>
   :<p>Aún no hay equipos con {LEAGUE_MIN_TEAM} o más integrantes activos.</p>}
   <p className="muted">Solo cuentan casos con evidencia revisada por un manager o admin, sin errores críticos. Partners externos no participan.</p>
   {isAdmin&&toggle('0','Desactivar liga',true)}</section>}
 </main></LocalizedContent>;
}
