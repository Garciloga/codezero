import {notFound, redirect} from 'next/navigation';
import {analyticsOrganizations, prismaAnalyticsEnabled, readOrganizationAnalytics} from '../../../../lib/detroid/prisma-analytics-server';
import OrganizationDashboard from '../../../components/prisma-analytics/organization-dashboard';
import styles from '../../../components/orbit-surface.module.css';
import Shell from '../shell';
import {analyticsParams} from '../params';
export const dynamic = 'force-dynamic';
export const metadata = {title: 'Empresa · Prisma · Garciloga', robots: {index: false, follow: false}};
export default async function Page({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  if (!prismaAnalyticsEnabled()) notFound();
  const p = analyticsParams(await searchParams, ['empresa', 'a', 'b']); if (!p) notFound();
  const orgs = await analyticsOrganizations(); if (!orgs) redirect('/login');
  const org = p.org ?? orgs.find(o => o.admin)?.id ?? null; if (!org) notFound();
  const r = await readOrganizationAnalytics(org, p.cohorts); if (!r) redirect('/login');
  if ('forbidden' in r) notFound();
  const month = new Date().toISOString().slice(0, 7);
  const options = r.data.units.filter(u => !u.suppressed);
  const form = <form className={styles.filters} method="get" aria-label="Comparar cohortes"><input type="hidden" name="empresa" value={org}/>
    <label>Unidad A<select name="a" defaultValue={p.cohorts?.[0] ?? ''}>{options.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
    <label>Unidad B<select name="b" defaultValue={p.cohorts?.[1] ?? ''}>{options.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
    <button className={styles.button} type="submit">Comparar</button></form>;
  return <Shell title="Vista ejecutiva" subtitle="Agregados por equipos y áreas, con supresión de grupos pequeños." orgs={orgs} org={org} level="organization">
    <OrganizationDashboard data={r.data} exportHref={`/analytics/prisma/empresa/informe?empresa=${org}&mes=${month}`} cohortForm={options.length >= 2 ? form : undefined}/></Shell>;
}
