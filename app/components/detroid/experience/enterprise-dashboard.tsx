'use client';
import LocalizedClient from "../../localization/client";
import type {CorporateAnalyticsReport,CorporateMetricKey} from '../../../../lib/detroid/enterprise/analytics';

import {validSealedCorporateReport} from './sealed-report-presentation';
import {useId,useState} from 'react';
import type {Locale} from '../../../../lib/localization/shared';
import {enterpriseMetricRate,enterprisePage,validEnterpriseSnapshot,
 type EnterpriseAnalyticsView,type SafeEnterpriseMetric} from './enterprise-projection';
import {copyForEnterprise} from './enterprise-copy';
import styles from './enterprise-dashboard.module.css';
import { Button } from "../../../ui";

type Copy=ReturnType<typeof copyForEnterprise>;
function Metric({cell,label,t,locale}:{cell:SafeEnterpriseMetric;label:string;t:Copy;locale:Locale}){
 const rate=enterpriseMetricRate(cell);
 if(cell.kind==='withheld'||rate===null)return <LocalizedClient><div className={styles.metric}><span>{label}</span>
  <strong>{cell.kind==='withheld'?(cell.reason==='small_group'?t.small_group:
    cell.reason==='complementary'?t.complementary:t.unavailableMetric):t.unavailableMetric}</strong></div></LocalizedClient>;
 return <LocalizedClient><div className={styles.metric}><span>{label}</span><strong>{new Intl.NumberFormat(locale,{
  maximumFractionDigits:1}).format(rate)}%</strong>
  <progress max={100} value={rate} aria-label={label+": "+rate+"%"}/><small>{t.metricDetail}: {cell.numerator} / {cell.denominator}</small></div></LocalizedClient>;
}
function Pager({index,pages,onChange,t}:{index:number;pages:number;onChange:(next:number)=>void;t:Copy}){
 if(pages<=1)return null;
 return <LocalizedClient><div className={styles.pager} role="group" aria-label={t.page}>
  <Button variant="secondary" disabled={index===0} onClick={()=>onChange(index-1)}>{t.previous}</Button>
  <span aria-live="polite">{t.page} {index+1} {t.of} {pages}</span>
  <Button variant="secondary" disabled={index>=pages-1} onClick={()=>onChange(index+1)}>{t.next}</Button>
 </div></LocalizedClient>;
}

/** Never accept raw employees, member IDs or client-supplied aggregate calculations.
 * The enclosing server must verify session, org, grants and suppression on EVERY read.
 * No API calls, navigation, session logic, theme scheduling or publication actions. */
export default function DetroidEnterpriseDashboard({view,locale}:{view:EnterpriseAnalyticsView;locale:Locale}){
 const t=copyForEnterprise(locale),titleId=useId();
 const [campaignIndex,setCampaignIndex]=useState(0),[scenarioIndex,setScenarioIndex]=useState(0);
 const data=view.kind==='ready'&&view.source==='authorized_enterprise_aggregate_v1'&&
   validEnterpriseSnapshot(view.snapshot)?view.snapshot:null;
 const campaigns=data?enterprisePage(data.campaigns,campaignIndex):null;
 const scenarios=data?enterprisePage(data.scenarios,scenarioIndex):null;
 const message=view.kind==='loading'?t.loading:view.kind==='empty'?t.empty:
   view.kind==='denied'?t.denied:view.kind==='error'?t.error:
   view.kind==='unavailable'?t.unavailable:view.kind==='insufficient'?t.insufficient:t.invalid;
 const time=data?new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(new Date(data.readAt)):null;
 return <LocalizedClient><section className={styles.root} lang={locale} aria-labelledby={titleId} aria-busy={view.kind==='loading'}>
  <header className={styles.header}><p className={styles.eyebrow}>GARCILOGA · PRISMA</p>
   <h2 id={titleId}>{t.title}</h2><p>{t.subtitle}</p></header>
  {data&&campaigns&&scenarios?<>
   <p className={styles.date}>{t.readAt}: <time dateTime={data.readAt}>{time}</time></p>
   <div className={styles.summary} role="group" aria-label={t.count}>
    <Metric cell={data.metrics.participation} label={t.participation} locale={locale} t={t}/>
    <Metric cell={data.metrics.coverage} label={t.coverage} locale={locale} t={t}/>
   </div>
   {data.metrics.participation.kind==='withheld'&&data.metrics.coverage.kind==='withheld'&&
     <p className={styles.note} role="status">{t.notEnough}</p>}
   <div className={styles.sections}>
    <section aria-labelledby={titleId+'-campaigns'}>
     <div className={styles.sectionHeading}><h3 id={titleId+'-campaigns'}>{t.campaign}</h3>
      <small>{t.count}: {campaigns.total}</small></div>
     {campaigns.total===0?<p className={styles.empty}>{t.empty}</p>:
      <ul className={styles.list}>{campaigns.rows.map(item=><li key={item.id} className={styles.card}>
       <div className={styles.cardHeading}><h4>{item.title}</h4><span className={styles.state}>{t[item.status]}</span></div>
       <p>{t.scenariosCount}: {item.scenarioCount===null?t.unknown:item.scenarioCount}</p>
       <Metric cell={item.participation} label={t.participation} locale={locale} t={t}/>
      </li>)}</ul>}
     <Pager index={campaigns.page} pages={campaigns.pages} onChange={setCampaignIndex} t={t}/>
    </section>
    <section aria-labelledby={titleId+'-scenarios'}>
     <div className={styles.sectionHeading}><h3 id={titleId+'-scenarios'}>{t.scenario}</h3>
      <small>{t.count}: {scenarios.total}</small></div>
     {scenarios.total===0?<p className={styles.empty}>{t.empty}</p>:
      <ul className={styles.list}>{scenarios.rows.map(item=><li key={item.id} className={styles.card}>
       <div className={styles.cardHeading}><h4>{item.title}</h4><span className={styles.state}>{t[item.state]}</span></div>
       <p>{t.version}: {item.version} · {t.assignments}: {item.assignmentCount===null?t.unknown:item.assignmentCount}</p>
       <Metric cell={item.coverage} label={t.coverage} locale={locale} t={t}/>
      </li>)}</ul>}
     <Pager index={scenarios.page} pages={scenarios.pages} onChange={setScenarioIndex} t={t}/>
    </section>
   </div>
   <footer className={styles.footer}><p>{t.privacy}</p><p>{t.collectionHint}</p></footer>
  </>:<p className={styles.empty} role={view.kind==='denied'||view.kind==='error'||view.kind==='ready'?'alert':'status'}>{message}</p>}
 </section></LocalizedClient>;
}

/** Sealed corporate v1 uses coarse percentages, never the legacy exact-count
 * DTO. Do not reverse-engineer a denominator from the privacy-safe report. */
export function SealedCorporateDashboard({report,locale}:{report:CorporateAnalyticsReport;locale:Locale}){
 const title=useId(),t=copyForEnterprise(locale);
 const labels:Record<CorporateMetricKey,string>={decisionParticipation:t.participation,trainingCoverage:t.coverage,
  ...({es:{scenarioCompletion:'Escenarios completados',humanReview:'Revisión humana',trainingCompletion:'Formación completada'},en:{scenarioCompletion:'Scenario completion',humanReview:'Human review',trainingCompletion:'Training completion'},pt:{scenarioCompletion:'Cenários concluídos',humanReview:'Revisão humana',trainingCompletion:'Formação concluída'},fr:{scenarioCompletion:'Scénarios terminés',humanReview:'Révision humaine',trainingCompletion:'Formation terminée'}})[locale]};
 const keys=Object.keys(labels) as CorporateMetricKey[];
 if(!validSealedCorporateReport(report))return <LocalizedClient><section className={styles.root} lang={locale}><p role="alert">{t.invalid}</p></section></LocalizedClient>;
 return <LocalizedClient><section className={styles.root} lang={locale} aria-labelledby={title}>
  <header className={styles.header}><p className={styles.eyebrow}>GARCILOGA · PRISMA</p><h2 id={title}>{t.title}</h2>
   <p>{t.subtitle}</p><div className={styles.cohortHead}><span>{t.sealedCohort}</span><strong>{report.cohortMonth}</strong></div></header>
  <p className={styles.note}>{t.sealedPrivacy}</p>
  <div className={styles.sealedGrid}>{keys.map(key=>{
   const cell=report.metrics[key],trend=report.trends[key];
   return <article key={key} className={styles.sealedMetric} data-withheld={cell.status==='suppressed'}><h3>{labels[key]}</h3>
    {cell.status==='released'?<><strong>{new Intl.NumberFormat(locale).format(cell.percent!)} %</strong><progress max={100} value={cell.percent!} aria-label={labels[key]+': '+cell.percent+'%'}/></>:<p role="status">{t.notEnough}</p>}
    <p className={styles.trend}>{trend==='up'?t.trendUp:trend==='down'?t.trendDown:trend==='flat'?t.trendFlat:t.trendUnknown}</p>
   </article>;
  })}</div>
  <footer className={styles.footer}><p>{t.simulationScope}</p><p>{t.reviewScope}</p><p>{t.sealedPrivacy}</p></footer>
 </section></LocalizedClient>;
}
