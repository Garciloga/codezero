import LocalizedServer from "../../../components/localization/server";
import {serverTranslator} from "../../../../lib/localization/server";
import {notFound, redirect} from 'next/navigation';
import Link from 'next/link';
import {individualTeamMapEnabled} from '../../../../lib/prisma-evolution/narrative/team-sharing-server';
import {analyticsOrganizations, prismaAnalyticsEnabled, readTeamAnalytics} from '../../../../lib/detroid/prisma-analytics-server';
import TeamDashboard from '../../../components/prisma-analytics/team-dashboard';
import {teamDecisionMapPreviewEnabled} from '../../../../lib/detroid/team-decision-map-server';
import Shell from '../shell';
import {analyticsParams} from '../params';
export const dynamic = 'force-dynamic';
export const metadata = {title: 'Mi equipo · Prisma · Garciloga', robots: {index: false, follow: false}};
export default async function Page({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const t=await serverTranslator();
  if (!prismaAnalyticsEnabled()) notFound();
  const p = analyticsParams(await searchParams, ['empresa']); if (!p) notFound();
  const orgs = await analyticsOrganizations(); if (!orgs) redirect('/login');
  const org = p.org ?? orgs.find(o => o.team)?.id ?? null; if (!org) notFound();
  const r = await readTeamAnalytics(org); if (!r) redirect('/login');
  if ('forbidden' in r) notFound();
  return <LocalizedServer><Shell title="Mi equipo" subtitle={t("Solo personas bajo tu responsabilidad y autorización.")} orgs={orgs} org={org} level="team"><>{teamDecisionMapPreviewEnabled() && <p><Link prefetch={false} href={`/analytics/prisma/equipo/decisiones?empresa=${org}`}>Ver mapa de decisiones · trayectoria planificada</Link></p>}<TeamDashboard data={r.data} organizationId={org} individualMaps={individualTeamMapEnabled()}/></></Shell></LocalizedServer>;
}
