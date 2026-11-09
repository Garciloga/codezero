import {DASHBOARD_WIDGET_LABELS as WIDGETS} from '../../lib/localization/dashboard-widget-labels';
import OrbitPlatformHome from './orbit-platform-home';
import OrbitTeamHome from './orbit-team-home';
import ReadingResume from "../components/reading-resume";
import './inicio.css';
import Link from 'next/link';
import {Suspense} from 'react';
import {redirect} from 'next/navigation';
import type {Metadata} from 'next';
import LocalizedContent from '../components/localization/server';
import {getServerUser, createServerSupabase} from '../../lib/supabase-server';
import {createAdminSupabase, requireAdmin} from '../../lib/admin';
import {accountNavigation, organizationView} from '../../lib/organization-server';
import {roleTrainingEnabled} from '../../lib/role-training-policy';
import {positionState} from '../../lib/position-server';
import {positionProgram} from '../../lib/position-curriculum';
import {trainingPerson} from '../../lib/role-training-server';
import {loadNotices} from '../../lib/notifications-server';
import {pendingProductRoadmap} from '../../lib/product-roadmap';
import {workspaceProductionEnabled} from '../../lib/workspace-sandbox';
import {codeRuntimeConfiguration} from '../../lib/code-runtime-policy';
import {localeContext,serverTranslator} from '../../lib/localization/server';
import {HOME_VIEW_LABELS, availableHomeViews, greeting, lessonProgress, resolveHomeView, type HomeView} from '../../lib/home-dashboard';
import StudentHome, {type StudentHomeData} from './student-home';
import ManagerHome, {type TeamPerson} from './manager-home';
import CompanyHome from './company-home';
import {type PlatformHomeData} from './platform-home';
import {loadHomeInsights} from '../../lib/home-insights-server';
import type {HomeFilters,HomeInsights} from '../../lib/home-insights';
import EvidencePanel from './evidence-panel';
import {competencyProfile} from '../../lib/competency-matrix';
import ActivationReturn from '../components/activation-return';
import {IntroDesktopLinks} from '../components/intro-guides';
import {learningDashboardSnapshot,dashboardCompetencySummary} from '../../lib/dashboard-learning';
import {loadDashboardCourses} from '../../lib/dashboard-courses-server';
import {LearningMetrics,RecentLearning,PublishedCourseSummary} from './learning-widgets';
import PeerProgressSection from '../components/experience/peer-progress-section';
import LeadershipDashboard from '../components/experience/leadership-dashboard';
import TeamPeerVisibilityControl from '../components/experience/team-peer-visibility-control';
import {loadLeaderDashboard} from '../../lib/leader-dashboard-server';
import {controllablePeerTeams} from '../../lib/team-peer-visibility-server';
import InicioTimeClock from './time-clock-widget';
import {readCompanyMobileExperience} from '../../lib/company-mobile-experience';
import {employeePocketRequired} from '../../lib/pocket/employee-experience';
import {mobileToolboxPaused} from '../../lib/mobile-release';
import InicioTimeOff from './time-off-entry';

export const metadata: Metadata = {title: 'Inicio',robots:{index:false,follow:false}};
export const dynamic = 'force-dynamic';

type PageProps = {searchParams: Promise<{vista?: string; persona?: string;equipo?:string;periodo?:string;programa?:string;competencia?:string}>};

/** Optional sections never take the whole home page down. */
async function optional<T>(load: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await load();
  } catch {
    return fallback;
  }
}

function roadmapItems() {
  const messaging = workspaceProductionEnabled();
  return pendingProductRoadmap({
    companyMessaging: messaging,
    codePractice: Boolean(codeRuntimeConfiguration(process.env)),
    roleTraining: roleTrainingEnabled(),
    community: messaging,
  });
}

export default async function Inicio({searchParams}: PageProps) {
  // Independent session, navigation and locale reads should not serialize the
  // entire first paint on Android. Authorization checks remain server-side.
  const [{data:{user}},params,account,{locale:pageLocale},translate] = await Promise.all([
    getServerUser(),searchParams,accountNavigation(),localeContext(),serverTranslator(),
  ]);
  if (!user) redirect('/login');
  if(!account||account.profile?.status!=='active')redirect('/profile');
  const org = account?.organization ?? null;
  const platformRole = account?.profile?.role ?? null;
  if(org && !mobileToolboxPaused() && !['owner','admin'].includes(org.role) && !['owner','admin'].includes(platformRole??'')){
    const experience=await readCompanyMobileExperience(await createServerSupabase(),org.organization_id);
    if(employeePocketRequired({companyRole:org.role,platformRole,experience,paused:false}))redirect('/mobile');
  }
  const views = availableHomeViews({
    orgRole: org?.role ?? null,
    canViewTeams: Boolean((org as {can_view_teams?: boolean} | null)?.can_view_teams),
    platformRole,
  });
  const view = resolveHomeView(params.vista ?? 'alumno', views);
  const now = new Date();
  const firstName = account?.profile?.full_name?.trim().split(/\s+/)[0] || 'de nuevo';
  const hello = greeting(now);
  const dateLabel = new Intl.DateTimeFormat(pageLocale, {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Mexico_City'}).format(now);
  const orgId = org?.organization_id ?? null;
  const base = orgId ? '/teams/' + orgId : '';
  const filters:HomeFilters={team:typeof params.equipo==='string'?params.equipo:undefined,
    period:params.periodo==='30'||params.periodo==='90'?params.periodo:'all',
    program:typeof params.programa==='string'?params.programa:undefined,
    competency:typeof params.competencia==='string'?params.competencia:undefined};

  let content: React.ReactNode = null;

  if (view === 'alumno') {
    const insightPromise=loadHomeInsights(orgId,'self',[{user_id:user.id,display_name:firstName,learning_position_key:null}],filters);
    const data=await studentData(user.id, orgId, firstName, hello, dateLabel);
    data.canViewTeam=views.includes('manager');
    content=<StudentHome translate={translate} data={data} userId={user.id} evidence={<Suspense fallback={<p role="status">Cargando tus herramientas de desarrollo…</p>}><StudentInsightPanel insightPromise={insightPromise} data={data} userId={user.id} filters={filters} base={base} locale={pageLocale}/></Suspense>}/>;
  } else if (view === 'manager' && orgId) {
    const team = await optional(() => organizationView(orgId, ['owner', 'admin', 'manager', 'supervisor']), null);
    const insight=team?await loadHomeInsights(orgId,'team',team.people.filter(p=>p.user_id!==user.id).map(p=>({...p,learning_position_key:null})),filters):null;
    const people = team&&insight ? toTeamPeople(team.people.filter(p => p.user_id !== user.id),insight) : [];
    const [leader,sharing]=team?await Promise.all([
      insight?optional(()=>loadLeaderDashboard(team,insight,user.id,orgId),null):Promise.resolve(null),
      optional(()=>controllablePeerTeams(team,orgId),[]),
    ]):[null,[]];
    // If access or reading fails, show the shared unavailable state, not a fictitious empty team.
    content = team ? (
      <OrbitTeamHome view="manager" locale={pageLocale} name={firstName} greeting={hello} organizationName={org?.name??'Tu empresa'} base={base} people={people} unavailable={!insight||insight.errors.some(e=>['assignments','results','members'].includes(e))}>
      <ManagerHome translate={translate} data={{name: firstName, greeting: hello, organizationName: org?.name ?? 'Tu empresa', base, people, selected: typeof params.persona === 'string' ? params.persona : null}} unavailable={insight?.errors.some(e=>['assignments','results','history','profiles','members'].includes(e))} management={<>{leader&&<LeadershipDashboard data={leader} base={base}/>} {sharing.length>0&&<TeamPeerVisibilityControl organizationId={orgId} options={sharing}/>}</>} evidence={insight?<EvidencePanel accountKey={user.id} data={insight} view="manager" filters={filters} base={base} locale={pageLocale}/>:null}/></OrbitTeamHome>
    ) : null;
  } else if (view === 'empresa' && orgId) {
    const team = await optional(() => organizationView(orgId, ['owner', 'admin']), null);
    const insight=team?await loadHomeInsights(orgId,'company',team.people.map(p=>({...p,learning_position_key:null})),filters):null;
    const supabase = await createServerSupabase();
    type ContractInfo = {seat_limit: number; plan_name: string | null; valid_until: string | null};
    type ContractLoad = {state: 'active' | 'inactive' | 'unavailable'; contract: ContractInfo | null};
    const contractLoad = await optional<ContractLoad>(async () => {
      const {data, error} = await supabase.from('organization_contracts').select('seat_limit,plan_name,valid_until,active').eq('organization_id', orgId).maybeSingle();
      if (error) throw error;
      if (!data?.active) return {state: 'inactive', contract: null};
      const seatLimit = Number(data.seat_limit);
      if (!Number.isSafeInteger(seatLimit) || seatLimit < 1) throw new Error('CONTRACT_SEATS_UNAVAILABLE');
      return {state: 'active', contract: {seat_limit: seatLimit, plan_name: data.plan_name ?? null, valid_until: data.valid_until ?? null}};
    }, {state: 'unavailable', contract: null});
    const [leader,sharing]=team?await Promise.all([
      insight?optional(()=>loadLeaderDashboard(team,insight,user.id,orgId),null):Promise.resolve(null),
      optional(()=>controllablePeerTeams(team,orgId),[]),
    ]):[null,[]];
    // A read failure or revoked role is not an organization with zero employees.
    content = team ? (
      <OrbitTeamHome view="company" locale={pageLocale} name={firstName} greeting={hello} organizationName={org?.name??'Tu empresa'} base={base} people={insight?toTeamPeople(team.people,insight):[]} unavailable={!insight||insight.errors.some(e=>['assignments','results','members'].includes(e))}>
      <CompanyHome translate={translate} data={{greeting: hello, name: firstName, organizationName: org?.name ?? 'Tu empresa', base, isOwner: org?.role === 'owner', people: toTeamPeople(team.people,insight!),activeMembers:team.people.length, contract: contractLoad.contract, contractState: contractLoad.state}} unavailable={insight?.errors.some(e=>['assignments','results','history','profiles','members'].includes(e))} management={<>{leader&&<LeadershipDashboard data={leader} base={base}/>} {sharing.length>0&&<TeamPeerVisibilityControl organizationId={orgId} options={sharing}/>}</>} evidence={insight?<EvidencePanel accountKey={user.id} data={insight} view="empresa" filters={filters} base={base} locale={pageLocale}/>:null}/></OrbitTeamHome>
    ) : null;
  } else if (view === 'admin') {
    const allowed = await optional(async () => {
      await requireAdmin(user.id);
      return true;
    }, false);
    content = allowed ? <OrbitPlatformHome locale={pageLocale} data={await platformData(firstName, hello, platformRole === 'owner')}/> : null;
  }

  return (
    <LocalizedContent>
      <main className="wrap inicio-page">
        <ActivationReturn userId={user.id}/>
        <IntroDesktopLinks userId={user.id}/>
        <div className="inicio">
          {views.length > 1 && (
            <nav className="inicio-tabs" aria-label="Vista por rol">
              {views.map((v: HomeView) => (
                <Link prefetch={false} key={v} href={`/inicio?vista=${v}`} aria-current={v === view ? 'page' : undefined}>{HOME_VIEW_LABELS[v]}</Link>
              ))}
            </nav>
          )}
          <Suspense fallback={<p className="inicio-empty" role="status">Consultando asistencia…</p>}>
            <InicioTimeClock organizationId={orgId} userId={user.id}/>
          </Suspense>
          <Suspense fallback={null}>
            <InicioTimeOff organizationId={orgId}/>
          </Suspense>
          {content ?? <p className="inicio-empty">No pudimos cargar esta vista. Intenta de nuevo en unos minutos.</p>}
        </div>
      </main>
    </LocalizedContent>
  );
}

async function StudentInsightPanel({insightPromise,data,userId,filters,base,locale}:{
  insightPromise:Promise<HomeInsights>;data:StudentHomeData;userId:string;filters:HomeFilters;base:string;
  locale:'es'|'en'|'pt'|'fr';
}){
  // An analytics outage should not replace the whole learning home.
  let insight:HomeInsights;
  try {insight=await insightPromise;}
  catch {return <p className="inicio-empty">El análisis está temporalmente no disponible. Tu ruta y avance siguen accesibles.</p>;}
  return <><ReadingResume userId={userId}/><PeerProgressSection organizationId={data.organizationId}/><EvidencePanel accountKey={userId} data={insight} view="alumno" filters={filters} base={base} locale={locale} extraWidgets={[
    ...(data.academic===undefined?[]:[
      {id:'academic',title:WIDGETS.academic,content:<LearningMetrics data={data.academic}/>},
      {id:'recent',title:WIDGETS.recent,content:<RecentLearning data={data.academic} locale={locale}/>},
    ]),
    ...(data.courses?[{id:'courses',title:WIDGETS.courses,content:<PublishedCourseSummary data={data.courses}/>}]:[]),
  ]}/></>;
}

function toTeamPeople(people: NonNullable<Awaited<ReturnType<typeof organizationView>>>['people'],insight:HomeInsights): TeamPerson[] {
  return people.filter(p=>insight.rows.some(r=>r.user_id===p.user_id)).map(p => {const r=insight.rows.find(r=>r.user_id===p.user_id)!;return ({
    user_id: p.user_id,
    display_name: p.display_name,
    job_title: p.job_title ?? null,
    percent: r.percent,
    total: r.total,
    completed: r.completed,
    pending: r.pending.length,
    overdue: insight.errors.some(e=>['assignments','results'].includes(e))?0:r.overdue.length,
    alert: p.alert,
    strongest: r.strengths[0]?.name??null,
    weakest: r.gaps[0]?.name??null,
    competencies: r.competencies.filter(c=>c.count>=3).map(c=>({name:c.name,score:c.level*25})),
  });});
}

async function studentData(userId: string, orgId: string | null, name: string, hello: string, dateLabel: string): Promise<StudentHomeData> {
  const supabase = await createServerSupabase();
  const {locale} = await localeContext();
  const training = roleTrainingEnabled();
    const [state, profile, rawNotices, portfolio, certificates, courses] = await Promise.all([
    training ? optional(() => positionState(orgId), null) : Promise.resolve(null),
    optional(async () => (await supabase.from('profiles').select('learning_position_key').eq('id', userId).maybeSingle()).data, null),
    optional(loadNotices, null),
    optional(async () => {
      const {data, error} = await createAdminSupabase().from('public_portfolios').select('share_token,published').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data;
    }, null),
    optional(async () => {
      const {count, error} = await supabase.from('certificates').select('id', {count: 'exact', head: true}).eq('user_id', userId);
      if (error) throw error;
      return count ?? 0;
    }, null),
    loadDashboardCourses(),
  ]);

  // Partial notice sources cannot prove an unread total. The full center retains its own diagnostics.
  const notices=rawNotices?.unavailable.length?null:rawNotices;
  const program = positionProgram(state?.position ?? profile?.learning_position_key);
  let position: StudentHomeData['position'] = null;
  if (program) {
    // The progress read may fail or the training feature may be disabled. Never turn that into 0%.
    const completed = state?.completed ?? null;
    const progress = state?.progress[program.key];
    const {done, percent} = lessonProgress(program.lessons, completed);
    const next = completed ? program.lessons.find(l => !completed.has(l.key) && (l.level === 1 || Boolean(progress?.passed.has(l.level - 1)))) : null;
    const orgPart = orgId ? '&organization_id=' + encodeURIComponent(orgId) : '';
    position = {
      title: program.title,
      percent,
      done,
      total: program.lessons.length,
      nextTitle: next ? next.title[locale] ?? next.title.es ?? null : null,
      nextHref: '/positions?position=' + encodeURIComponent(program.key) + (next ? '&item=' + encodeURIComponent(next.key) : '') + orgPart,
    };
  }

  const trainingData=state?.person??(training?await optional(()=>trainingPerson(userId,orgId),null):null);
  const summary=trainingData?competencyProfile(trainingData.evidence.filter(e=>e.review_source!=='self'),trainingData.profile):null;
  const competencies = summary?.competencies.map(c => ({name: c.name, level: c.level, expected: c.expected, count: c.count})) ?? [];
  const measured=dashboardCompetencySummary(summary?.competencies??null);
  const strengths = measured?.strengths ?? [];
  const gaps = measured?.gaps ?? [];
  const unread = (notices?.notices ?? []).filter(n => !n.read);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '');

  return {
    locale,
    organizationId: orgId,
    name,
    greeting: hello,
    dateLabel,
    position,
    pickPositionHref: '/positions' + (orgId ? '?organization_id=' + encodeURIComponent(orgId) : ''),
    competencies,
    strengths,
    gaps,
    notices: unread.slice(0, 4).map(n => ({id: n.id, title: n.title, href: n.href, at: n.at})),
    unread: notices === null ? null : unread.length,
    portfolio: {
      published: Boolean(portfolio?.published),
      shareHref: portfolio?.published && portfolio.share_token ? `${appUrl}/portfolio/share/${portfolio.share_token}` : null,
    },
    certificates,
    roadmap: roadmapItems().slice(0, 4).map(r => r.label),
    learningUnavailable:state===null,
    academic:training?learningDashboardSnapshot(program,state&&program?state.progress[program.key]:null,state?.submissions??[],state?.person.evidence??[],locale,orgId):undefined,
    courses,
    evidenceUnavailable:summary===null,
  };
}

async function platformData(name: string, hello: string, isOwner: boolean): Promise<PlatformHomeData> {
  const admin = createAdminSupabase();
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const count = async (query: PromiseLike<{count: number | null; error: unknown}>) => {
    const {count, error} = await query;
    if (error) throw error;
    return count ?? 0;
  };
  const [users, newUsers, paying, organizations, certificates, metrics] = await Promise.all([
    optional(() => count(admin.from('profiles').select('id', {count: 'exact', head: true})), null),
    optional(() => count(admin.from('profiles').select('id', {count: 'exact', head: true}).gte('created_at', since)), null),
    optional(() => count(admin.from('profiles').select('id', {count: 'exact', head: true}).neq('plan_name', 'free')), null),
    optional(() => count(admin.from('organizations').select('id', {count: 'exact', head: true}).eq('active', true)), null),
    optional(() => count(admin.from('certificates').select('id', {count: 'exact', head: true}).gte('issued_at', since)), null),
    optional(async () => {
      const {data, error} = await admin.from('site_daily_metrics').select('page_key,visits').gte('day', since.slice(0, 10)).limit(5000);
      if (error) throw error;
      return data ?? [];
    }, null),
  ]);
  const byPage = new Map<string, number>();
  for (const row of metrics ?? []) byPage.set(String(row.page_key), (byPage.get(String(row.page_key)) ?? 0) + Number(row.visits ?? 0));
  const topPages = [...byPage.entries()].map(([page, visits]) => ({page, visits})).sort((a, b) => b.visits - a.visits).slice(0, 7);
  return {
    greeting: hello,
    name,
    isOwner,
    users,
    newUsers,
    paying,
    organizations,
    certificates,
    visits: metrics ? [...byPage.values()].reduce((a, b) => a + b, 0) : null,
    topPages,
    roadmap: roadmapItems().map(r => ({key: r.key, label: r.label, audience: r.audience})),
  };
}



