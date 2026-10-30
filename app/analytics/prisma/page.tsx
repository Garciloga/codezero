import {notFound, redirect} from 'next/navigation';
import {analyticsOrganizations, prismaAnalyticsEnabled, readIndividualAnalytics} from '../../../lib/detroid/prisma-analytics-server';
import IndividualDashboard from '../../components/prisma-analytics/individual-dashboard';
import Shell from './shell';
import {analyticsParams} from './params';
export const dynamic = 'force-dynamic';
export const metadata = {title: 'Mi evolución · Prisma · Garciloga', robots: {index: false, follow: false}};
export default async function Page({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  if (!prismaAnalyticsEnabled()) notFound();
  const p = analyticsParams(await searchParams, ['empresa']); if (!p) notFound();
  const orgs = await analyticsOrganizations(); if (!orgs) redirect('/login');
  const r = await readIndividualAnalytics(p.org); if (!r) redirect('/login');
  if ('forbidden' in r) notFound();
  return <Shell title="Mi evolución" subtitle="Tu información es privada. Solo tú ves tus decisiones de Prisma." orgs={orgs} org={p.org} level="individual"><IndividualDashboard data={r.data}/></Shell>;
}
