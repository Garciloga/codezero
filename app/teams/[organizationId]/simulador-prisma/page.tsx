import LocalizedServer from "../../../components/localization/server";
import {localeContext} from "../../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../../lib/localization/shared";
import 'server-only';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {requireOrganization} from '../../../../lib/organization-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {prismaV2TeamEnabled, teamResults} from '../../../../lib/prisma-engine-v2/team-server';
import type {CloseOutcome} from '../../../../lib/prisma-engine-v2/types';
import '../../../design-system/app-components.css';
import styles from './page.module.css';
import "../team-governance.css";

export const dynamic = 'force-dynamic';
export const metadata = {title: 'Simulaciones compartidas · Prisma · Garciloga', robots: {index: false, follow: false}};
const LEADERS = ['owner', 'admin', 'manager', 'supervisor'];
const OUTCOME: Record<CloseOutcome, string> = {
  referencia: 'Referencia', expansion: 'Expansión', upsell: 'Venta adicional', renovacion: 'Renovación',
  renovacionParcial: 'Resultado parcial', pausa: 'En pausa', escalamiento: 'Escalamiento', churn: 'Pérdida',
};
const date = (iso: string,tag="es-MX") => new Date(iso).toLocaleDateString(tag, {day: 'numeric', month: 'short', year: 'numeric'});

/**
 * Solo muestra simulaciones que cada persona compartió con esta organización y que este líder
 * puede ver por jerarquía (o por ser owner/admin). La base de datos verifica todo y deja bitácora.
 */
export default async function SharedSimulations({params}: {params: Promise<{organizationId: string}>}) {
  const {locale}=await localeContext();
  const {organizationId: org} = await params;
  if (!prismaV2TeamEnabled() || !isUuid(org)) notFound();
  await requireOrganization(org, LEADERS);
  const team = await teamResults(org).catch(() => null);
  if (!team) notFound();
  const outcomes = Object.entries(team.outcomes) as [CloseOutcome, number][];

  return <LocalizedServer><main className="wrap gx-page gds-app team-governance">
    <header className="gx-heading gds-app-heading-row">
      <div><p className="gx-eyebrow">PRISMA · SIMULADOR DE TRABAJO</p><h1>Simulaciones compartidas por tu equipo</h1></div>
      <Link prefetch={false} className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link>
    </header>
    <p className={styles.note}>Solo ves las simulaciones terminadas que cada persona decidió compartir contigo. Son práctica:
      sirven para conversar sobre decisiones, no para evaluar desempeño ni cuentan como evidencia de competencia.
      Cada consulta queda registrada.</p>

    {team.total === 0 ? <section className={styles.empty}>
      <h2>Todavía no hay simulaciones compartidas</h2>
      <p>Cuando una persona termine una simulación en el Simulador Prisma, puede usar «Compartir con mi equipo» al final. Aparecerá aquí.</p>
    </section> : <>
      <section className={styles.summary} aria-label="Resumen del equipo">
        <article><strong>{team.total}</strong><span>simulaciones compartidas</span></article>
        <article><strong>{team.members.length}</strong><span>personas</span></article>
        <article className={styles.wide}><h2>Cómo terminaron</h2>
          <ul className={styles.tags}>{outcomes.map(([k, n]) => <li key={k} data-outcome={k}>{OUTCOME[k]} · {n}</li>)}</ul></article>
        <article className={styles.wide}><h2>Competencias más practicadas</h2>
          <ul className={styles.bars}>{team.competencies.slice(0, 6).map(c => <li key={c.key}>
            {c.label}<i style={{width: `${Math.round((c.people / team.members.length) * 100)}%`}}/><b>{c.people} {c.people === 1 ? 'persona' : 'personas'}</b>
          </li>)}</ul></article>
      </section>

      {team.members.map(m => <section key={m.id} className={styles.member}>
        <h2 translate="no">{m.name}</h2>
        <ul className={styles.results}>{m.results.map(r => <li key={r.id}>
          <div className={styles.head}><span className={styles.position}>{r.position}</span><time>{date(r.date,LANGUAGE_TAGS[locale])}</time></div>
          <h3>{r.scenarioTitle}</h3>
          <p className={styles.close} data-outcome={r.outcome}>{r.closeTitle}</p>
          <dl>
            <div><dt>Punto de no retorno</dt><dd>{r.noReturn ?? 'La última decisión'}</dd></div>
            <div><dt>Contexto</dt><dd>{r.industry} · {r.difficulty}{r.situation ? ` · ${r.situation}` : ''}</dd></div>
            {r.timeouts > 0 && <div><dt>Decisiones sin tomar a tiempo</dt><dd>{r.timeouts}</dd></div>}
          </dl>
          <ul className={styles.tags}>{r.competencies.slice(0, 4).map(c => <li key={c.key}>{c.label}</li>)}</ul>
        </li>)}</ul>
      </section>)}
      {team.skipped > 0 && <p className={styles.note}>{team.skipped} simulaciones no se pudieron mostrar porque su escenario cambió de versión.</p>}
    </>}
  </main></LocalizedServer>;
}
