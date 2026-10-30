import {notFound, redirect} from 'next/navigation';
import {analyticsOrganizations, prismaAnalyticsEnabled, readTeamAnalytics} from '../../../../lib/detroid/prisma-analytics-server';
import TeamDashboard from '../../../components/prisma-analytics/team-dashboard';
import Shell from '../shell';
import {analyticsParams} from '../params';
export const dynamic = 'force-dynamic';
export const metadata = {title: 'Mi equipo · Prisma · Garciloga', robots: {index: false, follow: false}};
export default async function Page({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  if (!prismaAnalyticsEnabled()) notFound();
  const p = analyticsParams(await searchParams, ['empresa']); if (!p) notFound();
  const orgs = await analyticsOrganizations(); if (!orgs) redirect('/login');
  const org = p.org ?? orgs.find(o => o.team)?.id ?? null; if (!org) notFound();
  const r = await readTeamAnalytics(org); if (!r) redirect('/login');
  if ('forbidden' in r) notFound();
  return <Shell title="Mi equipo" subtitle="Solo personas bajo tu responsabilidad y autorización." orgs={orgs} org={org} level="team"><TeamDashboard data={r.data}/></Shell>;
}
