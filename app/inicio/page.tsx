import './inicio.css';
import Link from 'next/link';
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
import {localeContext} from '../../lib/localization/server';
import {HOME_VIEW_LABELS, availableHomeViews, greeting, lessonProgress, resolveHomeView, type HomeView} from '../../lib/home-dashboard';
import StudentHome, {type StudentHomeData} from './student-home';
import ManagerHome, {type TeamPerson} from './manager-home';
import CompanyHome from './company-home';
import PlatformHome, {type PlatformHomeData} from './platform-home';

export const metadata: Metadata = {title: 'Inicio'};

type PageProps = {searchParams: Promise<{vista?: string; persona?: string}>};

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
  const {data: {user}} = await getServerUser();
  if (!user) redirect('/login');
  const params = await searchParams;
  const account = await accountNavigation();
  const org = account?.organization ?? null;
  const platformRole = account?.profile?.role ?? null;
  const views = availableHomeViews({
    orgRole: org?.role ?? null,
    canViewTeams: Boolean((org as {can_view_teams?: boolean} | null)?.can_view_teams),
    platformRole,
  });
  const view = resolveHomeView(params.vista, views);
  const now = new Date();
  const firstName = account?.profile?.full_name?.trim().split(/\s+/)[0] || 'de nuevo';
  const hello = greeting(now);
  const dateLabel = new Intl.DateTimeFormat('es-MX', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Mexico_City'}).format(now);
  const orgId = org?.organization_id ?? null;
  const base = orgId ? '/teams/' + orgId : '';

  let content: React.ReactNode = null;

  if (view === 'alumno') {
    const data = await studentData(user.id, orgId, firstName, hello, dateLabel);
    content = <StudentHome data={data}/>;
  } else if (view === 'manager' && orgId) {
    const team = await optional(() => organizationView(orgId, ['owner', 'admin', 'manager', 'supervisor']), null);
    const people = team ? toTeamPeople(team.people.filter(p => p.user_id !== user.id)) : [];
    // If access or reading fails, show the shared unavailable state, not a fictitious empty team.
    content = team ? (
      <ManagerHome data={{name: firstName, greeting: hello, organizationName: org?.name ?? 'Tu empresa', base, people, selected: typeof params.persona === 'string' ? params.persona : null}}/>
    ) : null;
  } else if (view === 'empresa' && orgId) {
    const team = await optional(() => organizationView(orgId, ['owner', 'admin']), null);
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
    // A read failure or revoked role is not an organization with zero employees.
    content = team ? (
      <CompanyHome data={{greeting: hello, name: firstName, organizationName: org?.name ?? 'Tu empresa', base, isOwner: org?.role === 'owner', people: toTeamPeople(team.people), contract: contractLoad.contract, contractState: contractLoad.state}}/>
    ) : null;
  } else if (view === 'admin') {
    const allowed = await optional(async () => {
      await requireAdmin(user.id);
      return true;
    }, false);
    content = allowed ? <PlatformHome data={await platformData(firstName, hello, platformRole === 'owner')}/> : null;
  }

  return (
    <LocalizedContent>
      <main className="wrap">
        <div className="inicio">
          {views.length > 1 && (
            <nav className="inicio-tabs" aria-label="Vista por rol">
              {views.map((v: HomeView) => (
                <Link prefetch={false} key={v} href={`/inicio?vista=${v}`} aria-current={v === view ? 'page' : undefined}>{HOME_VIEW_LABELS[v]}</Link>
              ))}
            </nav>
          )}
          {content ?? <p className="inicio-empty">No pudimos cargar esta vista. Intenta de nuevo en unos minutos.</p>}
        </div>
      </main>
    </LocalizedContent>
  );
}

function toTeamPeople(people: NonNullable<Awaited<ReturnType<typeof organizationView>>>['people']): TeamPerson[] {
  return people.map(p => ({
    user_id: p.user_id,
    display_name: p.display_name,
    job_title: p.job_title ?? null,
    percent: p.percent,
    total: p.total,
    completed: p.completed,
    pending: p.pending,
    alert: p.alert,
    strongest: p.strongest,
    weakest: p.weakest,
    competencies: p.competencies,
  }));
}

async function studentData(userId: string, orgId: string | null, name: string, hello: string, dateLabel: string): Promise<StudentHomeData> {
  const supabase = await createServerSupabase();
  const {locale} = await localeContext();
  const training = roleTrainingEnabled();
  const [state, profile, notices, portfolio, certificates] = await Promise.all([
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
  ]);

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

  const summary = state?.person.summary ?? (training ? (await optional(() => trainingPerson(userId, orgId), null))?.summary ?? null : null);
  const competencies = summary?.competencies.map(c => ({name: c.name, level: c.level, expected: c.expected, count: c.count})) ?? [];
  const strengths = summary?.strengths.map(c => ({name: c.name, level: c.level})) ?? [];
  const gaps = summary?.gaps.filter(c => c.expected !== null).map(c => ({name: c.name, level: c.level, expected: c.expected as number})) ?? [];
  const unread = (notices?.notices ?? []).filter(n => !n.read);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '');

  return {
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
