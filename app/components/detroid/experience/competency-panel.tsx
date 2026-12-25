'use client';

import LocalizedClient from "../../localization/client";
import {useEffect, useId, useState} from 'react';
import type {Locale} from '../../../../lib/localization/shared';
import {competencyPage, coverageCounts,
  type CompetencyFilter} from './competency-projection';
import {validPublicCompetencySnapshot, type PublicCompetencyRow, type PublicCompetencyView} from './competency-public';
import {copyForCompetencies} from './competency-copy';
import styles from './competency-panel.module.css';
import { Button, Select } from "../../../ui";

/** Read-only view. Its caller MUST authorize each canonical read and unmount on revoke. */
export default function DetroidCompetencyPanel({view,locale}: {view: PublicCompetencyView;locale: Locale}) {
  const t=copyForCompetencies(locale), heading=useId(), searchId=useId(), filterId=useId();
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<CompetencyFilter>('all');
  const [pageIndex,setPageIndex]=useState(0);
  const snapshot=view.kind==='ready'&&view.source==='authorized_public_competency_view'&&
    validPublicCompetencySnapshot(view.snapshot) ? view.snapshot : null;
  // Remount with an identity/context/readAt key when changing authorized snapshots.
  const counts=snapshot?coverageCounts(snapshot.competencies):null;
  const page=snapshot?competencyPage(snapshot.competencies,query,filter,pageIndex):null;
  useEffect(()=>{setPageIndex(0)},[query,filter]);
  const stateText=view.kind==='loading'?t.loading:view.kind==='empty'?t.empty:view.kind==='denied'?t.denied:
    view.kind==='error'?t.error:view.kind==='unavailable'?t.unavailable:t.invalid;
  const formatDate=(value:string)=>new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(new Date(value));
  const formatNumber=(value:number)=>new Intl.NumberFormat(locale).format(value);
  const statusLabel=(status:PublicCompetencyRow['coverageState'])=>t[status];
  return <LocalizedClient><section className={styles.root} lang={locale} aria-labelledby={heading} aria-busy={view.kind==='loading'}>
    <header className={styles.heading}><p className={styles.kicker}>GARCILOGA · PRISMA</p><h2 id={heading}>{t.title}</h2><p>{t.intro}</p></header>
    {snapshot&&page&&counts?<>
      <div className={styles.context}>
        <span>{snapshot.context.kind==='individual'?t.individual:t.organization}</span>
        <span>{t.readAt}: <time dateTime={snapshot.readAt}>{formatDate(snapshot.readAt)}</time></span>
        <span>{snapshot.profileVersion===null?t.noProfile:
          t.profile+' · v'+formatNumber(snapshot.profileVersion)}</span>
      </div>
      <div className={styles.coverage} role="group" aria-label={t.total}>
        {(['sufficient','pending_review','insufficient'] as const).map(status=><div className={styles.summaryCard} key={status} data-coverage={status}>
          <strong className={styles.summaryNumber}>{formatNumber(counts[status])}</strong><span>{statusLabel(status)}</span>
        </div>)}
      </div>
      <p className={styles.total}>{t.total}: <strong>{formatNumber(snapshot.competencies.length)}</strong></p>
      <div className={styles.filters}>
        <label htmlFor={searchId}>{t.search}<input id={searchId} type="search" value={query} maxLength={120}
          placeholder={t.searchHint} onChange={e=>setQuery(e.target.value)}/></label>
        <Select label={t.filter} value={String(filter)} onChange={e=>setFilter(e as CompetencyFilter)} options={[{ id: String("all"), label: t.all }, { id: String("sufficient"), label: t.sufficient }, { id: String("pending_review"), label: t.pending_review }, { id: String("insufficient"), label: t.insufficient }]} />
      </div>
      {page.rows.length===0?<p role="status" className={styles.empty}>{t.noMatch}</p>:
        <ul className={styles.cards}>{page.rows.map(row=><li key={row.key} className={styles.card} data-coverage={row.coverageState}>
          <div className={styles.cardHeader}><h3>{row.name}</h3><span className={styles.coverageTag}>{statusLabel(row.coverageState)}</span></div>
          <p className={styles.level}>{t.validated}: <strong>{row.validatedLevel===null?t.noLevel:
            formatNumber(row.validatedLevel)+'/4'}</strong></p>
          <details><summary>{t.details}</summary><dl className={styles.detailGrid}>
            <div><dt>{t.provisional}</dt><dd>{row.provisionalLevel===null?t.noSignal:
              formatNumber(row.provisionalLevel)+'/4'}</dd></div>
            <div><dt>{t.required}</dt><dd>{row.requiredLevel===null?t.noTarget:
              formatNumber(row.requiredLevel)+'/4'}</dd></div>
            <div><dt>{t.evidence}</dt><dd>{formatNumber(row.evidenceCount)}</dd></div>
            <div><dt>{t.cases}</dt><dd>{formatNumber(row.independentCaseCount)}</dd></div>
            <div><dt>{t.reviewed}</dt><dd>{row.lastReviewedAt===null?t.noReview:
              <time dateTime={row.lastReviewedAt}>{formatDate(row.lastReviewedAt)}</time>}</dd></div>
          </dl><p className={styles.privateNote}>{t.withheld}</p></details>
        </li>)}</ul>}
      {page.pageCount>1&&<nav className={styles.pagination} aria-label={t.page}>
        <Button variant="secondary" disabled={page.page===0} onClick={()=>setPageIndex(page.page-1)}>{t.previous}</Button>
        <span role="status" aria-live="polite">{t.page} {page.page+1} {t.of} {page.pageCount}</span>
        <Button variant="secondary" disabled={page.page===page.pageCount-1} onClick={()=>setPageIndex(page.page+1)}>{t.next}</Button>
      </nav>}
      <p className={styles.notice}>{t.notice}</p>
    </>:<p role={view.kind==='error'||view.kind==='denied'||view.kind==='ready'?'alert':'status'} className={styles.empty}>{stateText}</p>}
  </section></LocalizedClient>;
}
