import LocalizedServer from "../../../components/localization/server";
import {serverTranslator} from "../../../../lib/localization/server";
import {notFound, redirect} from 'next/navigation';
import {analyticsOrganizations, prismaAnalyticsEnabled, readOrganizationAnalytics} from '../../../../lib/detroid/prisma-analytics-server';
import OrganizationDashboard from '../../../components/prisma-analytics/organization-dashboard';
import styles from '../../../components/orbit-surface.module.css';
import Shell from '../shell';
import {analyticsParams} from '../params';
import { Select } from "../../../ui";
export const dynamic = 'force-dynamic';
export const metadata = {title: 'Empresa · Prisma · Garciloga', robots: {index: false, follow: false}};
export default async function Page({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const t=await serverTranslator();
  if (!prismaAnalyticsEnabled()) notFound();
  const p = analyticsParams(await searchParams, ['empresa', 'a', 'b']); if (!p) notFound();
  const orgs = await analyticsOrganizations(); if (!orgs) redirect('/login');
  const org = p.org ?? orgs.find(o => o.admin)?.id ?? null; if (!org) notFound();
  const r = await readOrganizationAnalytics(org, p.cohorts); if (!r) redirect('/login');
  if ('forbidden' in r) notFound();
  const month = new Date().toISOString().slice(0, 7);
  const options = r.data.units.filter(u => !u.suppressed);
  const form = <form className={styles.filters} method="get" aria-label="Comparar cohortes"><input type="hidden" name="empresa" value={org}/>
    <Select label="Unidad A" name="a" defaultValue={p.cohorts?.[0] ?? ''} options={[...options.map((u) => ({ id: String(u.id), label: String(u.name) }))]} />
    <Select label="Unidad B" name="b" defaultValue={p.cohorts?.[1] ?? ''} options={[...options.map((u) => ({ id: String(u.id), label: String(u.name) }))]} />
    <button className={styles.button} type="submit">Comparar</button></form>;
  return <LocalizedServer><Shell title="Vista ejecutiva" subtitle={t("Agregados por equipos y áreas, con supresión de grupos pequeños.")} orgs={orgs} org={org} level="organization">
    <OrganizationDashboard data={r.data} exportHref={`/analytics/prisma/empresa/informe?empresa=${org}&mes=${month}`} cohortForm={options.length >= 2 ? form : undefined}/></Shell></LocalizedServer>;
}
