'use client';

import LocalizedClient from "../../localization/client";
import {comparisonRows,comparisonMetricBars,type ComparisonFilter} from './comparison-view-model';
import {useEffect,useId,useState} from 'react';
import type {Locale} from '../../../../lib/localization/shared';
import {comparisonPage,validComparison,type ComparisonView,
  type SavedComparison} from './comparison-projection';
type PresentedDecision=NonNullable<SavedComparison['nodes'][number]['left']>;
type PresentedConsequences=NonNullable<SavedComparison['nodes'][number]['consequences']['left']>;
import {copyForComparison,type ComparisonCopy} from './comparison-copy';
import styles from './saved-attempt-comparison.module.css';
import { Button } from "../../../ui";

function AttemptDecision({side,heading,t}:{side:PresentedDecision|null;heading:string;t:ComparisonCopy}){
 return <LocalizedClient><section className={styles.attemptSide} aria-label={heading}>
  <h4>{heading}</h4>
  {side===null?<p className={styles.unknown}>{t.notVisited}</p>:<>
   <p><strong>{t.selected}:</strong> {side.label}</p>
   <dl className={styles.details}>
    <div><dt>{t.confidence}</dt><dd>{side.confidenceDeclared}%</dd></div>
    <div><dt>{t.assistance}</dt><dd>{side.assistance==='guided'?t.guided:t.independent}</dd></div>
   </dl>
  </>}
 </section></LocalizedClient>;
}
function ObservedConsequences({outcome,t,heading,number}:{
 outcome:PresentedConsequences|null;t:ComparisonCopy;heading:string;number:Intl.NumberFormat
}){
 if(!outcome||!outcome.observedDeferred.length)return null;
 return <LocalizedClient><section className={styles.attemptSide} aria-label={heading}>
  <h4>{heading} · {t.observedConsequences}</h4>
  <ol>{outcome.observedDeferred.map((effect,index)=><li key={effect.observedSequence+':'+effect.node+':'+index}>
   {t.observedAt} {effect.observedSequence} · {effect.node}
   <ul>{Object.entries(effect.delta).map(([key,value])=><li key={key}>{key}: {value>0?'+':''}{number.format(value)}</li>)}</ul>
  </li>)}</ol>
 </section></LocalizedClient>;
}

function MetricComparison({row,label,t,number}:{row:SavedComparison['metrics'][number];label:string;t:ComparisonCopy;number:Intl.NumberFormat}){
 const bars=comparisonMetricBars(row.left,row.right);
 const sides=bars?[{key:'left',label:t.left,value:row.left,bar:bars.left},{key:'right',label:t.right,value:row.right,bar:bars.right}]:[];
 return <LocalizedClient><article className={styles.metricCard}><h4>{label}</h4><p className={styles.metricDelta}>{t.difference}: <strong>{row.difference>0?'+':''}{number.format(row.difference)}</strong></p>
  {bars&&<div className={styles.metricBars} role="img" aria-label={label+': '+t.left+' '+number.format(row.left)+'; '+t.right+' '+number.format(row.right)}>{sides.map(side=><div className={styles.metricBarRow} key={side.key}><span>{side.label}</span><div className={styles.metricPlot}><span className={styles.metricZero}/><i data-side={side.key} style={{left:side.bar.left+'%',width:side.bar.width+'%'}}/></div><strong>{number.format(side.value)}</strong></div>)}</div>}
  <small>{t.metricScale}</small>
 </article></LocalizedClient>;
}

/** Consumes ONLY redacted presentSavedComparison DTO (Front 1).
 * The raw comparison engine result includes free-text reasons and MUST NEVER
 * reach this component or be serialized to the browser.
 * The parent must revoke all data on user/attempt/scope changes. */
export default function SavedAttemptComparison({view,locale,metricNames}:{
 view:ComparisonView;locale:Locale;metricNames?:Readonly<Record<string,string>>;
}){
 const t=copyForComparison(locale), headingId=useId();
 const [pageIndex,setPageIndex]=useState(0);
 const [filter,setFilter]=useState<ComparisonFilter>('all');
 const result=view.kind==='ready'&&view.source==='authorized_personal_comparison'&&
  validComparison(view.comparison)?view.comparison:null;
 const key=result?[result.scenario,result.version,result.left.id,result.left.revision,
  result.right.id,result.right.revision].join(':'):'';
 useEffect(()=>{setPageIndex(0);setFilter('all');},[key]);
 const filtered=result?comparisonRows(result.nodes,filter):[];
 const page=result?comparisonPage(filtered,pageIndex):null;
 const state=view.kind==='loading'?t.loading:view.kind==='empty'?t.empty:
  view.kind==='error'?t.error:view.kind==='denied'?t.denied:
  view.kind==='unavailable'?t.unavailable:t.invalid;
 const number=new Intl.NumberFormat(locale,{maximumFractionDigits:4});
 const metric=(key:string)=>metricNames?.[key]??key;
 const signed=(n:number)=>(n>0?'+':'')+number.format(n);
 return <LocalizedClient><section className={styles.root} lang={locale} aria-labelledby={headingId}
  aria-busy={view.kind==='loading'}>
  <header className={styles.header}><p className={styles.kicker}>GARCILOGA · PRISMA</p>
   <h2 id={headingId}>{t.title}</h2><p>{t.subtitle}</p></header>
  {result&&page?<>
   <div className={styles.context}>
    <p><span>{t.scenario}</span><strong>{result.scenario}</strong></p>
    <p><span>{t.version}</span><strong>{result.version}</strong></p>
    <p><span>{t.left}</span><strong>{result.left.id}</strong><small>{t.revision}: {result.left.revision}</small></p>
    <p><span>{t.right}</span><strong>{result.right.id}</strong><small>{t.revision}: {result.right.revision}</small></p>
   </div>
   <section className={styles.routeSummary} aria-label={t.routeSummary}>
    {[[t.sharedNodes,result.summary.sharedNodes],[t.changedNodes,result.summary.changedChoices],[t.routeOnlyNodes,result.summary.leftOnlyNodes+result.summary.rightOnlyNodes]].map(([label,value])=><article key={label}><span>{label}</span><strong>{value}</strong></article>)}
   </section>
   <section className={styles.section} aria-label={t.outcomes}>
    <h3>{t.outcomes}</h3>
    <div className={styles.metricGrid}>{result.metrics.map(row=><MetricComparison key={row.metric} row={row} label={metric(row.metric)} t={t} number={number}/>)}</div>
    {result.metrics.length?<div className={styles.tableScroll} tabIndex={0} role="region" aria-label={t.outcomes}>
     <table><thead><tr><th scope="col">{t.metric}</th><th scope="col">{t.left}</th>
      <th scope="col">{t.right}</th><th scope="col">{t.difference}</th></tr></thead>
      <tbody>{result.metrics.map(row=><tr key={row.metric}><th scope="row">{metric(row.metric)}</th>
       <td>{number.format(row.left)}</td><td>{number.format(row.right)}</td>
       <td>{signed(row.difference)}</td></tr>)}</tbody></table></div>:<p>{t.noDecisions}</p>}
    <p className={styles.notice}>{t.metricNotice}</p>
   </section>
   <section className={styles.section} aria-label={t.assistance}>
    <h3>{t.assistance}</h3><div className={styles.assistanceGrid}>
     <div><h4>{t.left}</h4><p>{t.guided}: {result.assistance.left.guided}</p>
      <p>{t.independent}: {result.assistance.left.independent}</p></div>
     <div><h4>{t.right}</h4><p>{t.guided}: {result.assistance.right.guided}</p>
      <p>{t.independent}: {result.assistance.right.independent}</p></div>
    </div>
   </section>
   <section className={styles.section} aria-label={t.decisions}>
    <div className={styles.sectionHeading}><h3>{t.decisions}</h3>
     <p role="status" aria-live="polite">{t.page} {page.page+1} {t.of} {page.pageCount} · {page.total}</p>
    </div>
    <div className={styles.filters} role="group" aria-label={t.filterTitle}>
     {([['all',t.allNodes],['changed',t.changedNodes],['route_only',t.routeOnlyNodes]] as const).map(([value,label])=><Button variant="secondary" key={value} aria-pressed={filter===value} onClick={()=>{setFilter(value);setPageIndex(0);}}>{label}</Button>)}
    </div>
    {page.rows.length?<ol className={styles.decisionList} start={page.start+1}>{page.rows.map(row=>
     <li key={row.node}><article className={styles.decisionCard}>
      <div className={styles.decisionHeading}><h4>{row.title}</h4>
       <p>{row.differences.choiceChanged===null?t.incomparable:
        row.differences.choiceChanged?t.different:t.same}</p></div>
      {row.differences.assistanceChanged!==null&&<p className={styles.note}>
       {row.differences.assistanceChanged?t.helpDifferent:t.helpSame}</p>}
      {row.differences.reasonChanged!==null&&<p className={styles.note}>
       {row.differences.reasonChanged?t.reasonChanged:t.reasonUnchanged}</p>}
      <div className={styles.pair}>
       <AttemptDecision side={row.left} heading={t.left} t={t}/>
       <AttemptDecision side={row.right} heading={t.right} t={t}/>
      </div>
      <div className={styles.pair}>
       <ObservedConsequences outcome={row.consequences.left} heading={t.left} t={t} number={number}/>
       <ObservedConsequences outcome={row.consequences.right} heading={t.right} t={t} number={number}/>
      </div>
     </article></li>)}</ol>:<p role="status">{t.noMatchingNodes}</p>}
    {page.pageCount>1&&<div className={styles.pageControls} role="group" aria-label={t.decisions}>
     <Button variant="secondary" disabled={page.page===0} onClick={()=>setPageIndex(page.page-1)}>{t.previous}</Button>
     <Button variant="secondary" disabled={page.page+1>=page.pageCount} onClick={()=>setPageIndex(page.page+1)}>{t.next}</Button>
    </div>}
   </section>
   <footer className={styles.footer}><p>{t.noCertification}</p><p>{t.noRanking}</p>
    <p>{t.restricted}</p><p>{t.reasonsRedacted}</p></footer>
  </>:<p className={styles.empty} role={view.kind==='error'||view.kind==='denied'||view.kind==='ready'?'alert':'status'}>{state}</p>}
 </section></LocalizedClient>;
}
