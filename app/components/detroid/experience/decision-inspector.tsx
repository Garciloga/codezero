'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import type {Journey} from '../../../../lib/detroid/retrospective';
import type {Locale} from '../../../../lib/localization/shared';
import {decisionInspector} from './decision-inspector-model';
import {comparisonMetricBars} from './comparison-view-model';
import {copyForInspector,inspectorMetricLabel} from './inspector-copy';
import {copyForTree} from './tree-copy';
import {riskDirection} from './risk-indicator';
import {projectPresentedChoicePage} from './choice-presentation';
import {summarizeObservedMetricChanges} from './metric-change-summary';
import {projectObservedEffectsPage} from './observed-effects-page';
import {projectMetricPage} from './metric-page';
import {pagesForSelectedNode,selectInspectorPage} from './inspector-paging';
import styles from './decision-inspector.module.css';
import { Button } from "../../../ui";

export default function DecisionInspector({journey,selected,locale,id,stageTitle,metricNames,onCause,effectsId,showChoices=true,choicePage=0,onChoicePage}:{
 journey:Journey;selected:number;locale:Locale;id:string;stageTitle?:string;
 metricNames?:Readonly<Record<string,string>>;onCause:(sequence:number)=>void;
 effectsId?:string;showChoices?:boolean;choicePage?:number;onChoicePage?:(page:number)=>void;
}){
 const [pageState,setPageState]=useState(()=>({selected,metricsPage:0,effectsPage:0}));
 const alignedPages=pagesForSelectedNode(pageState,selected);
 useEffect(()=>{setPageState(previous=>pagesForSelectedNode(previous,selected));},[selected]);
 // Avoid rescanning up to 5,001 authorized history nodes for a paging click.
 const model=useMemo(()=>decisionInspector(journey,selected),[journey,selected]);if(!model)return null;
 const t=copyForInspector(locale),tree=copyForTree(locale);
 const number=(value:number|null)=>value===null?t.unknown:String(value);
 const change=(value:number|null)=>value===null?t.unknown:(value>0?'+':'')+String(value);
 const metric=(key:string)=>inspectorMetricLabel(key,locale,metricNames);
 const metricView=projectMetricPage(model.metrics,alignedPages.metricsPage);
 const previews=metricView.items.flatMap(row=>{if(row.before===null||row.after===null)return [];const bars=comparisonMetricBars(row.before,row.after);return bars?[{row,bars}]:[];});
 const status=model.status==='current'?tree.active:model.status==='completed'?tree.done:tree.visited;
 const knownChoicePage=projectPresentedChoicePage(model.choices,choicePage,model.current,showChoices);
 const metricSummary=summarizeObservedMetricChanges(model.metrics);
 const effectView=projectObservedEffectsPage(model.effects,alignedPages.effectsPage);
 return <section id={id} className={styles.root} aria-live="off" aria-labelledby={id+'-heading'}>
  <p className={styles.kicker}>{tree.simulation}</p><h3 id={id+'-heading'}>{tree.selected}</h3>
  <h4>{t.description}</h4><p role="status" aria-live="polite">{model.selected+1} · {model.title}</p><p>{status}</p>
  <p><strong>{t.stage}:</strong> {stageTitle??t.noStage}</p>{stageTitle&&<p className={styles.note}>{t.stageNote}</p>}
  {model.decision?<>
   <p><strong>{model.decision.label}</strong></p><h4>{tree.reason}</h4><p>{model.decision.reason}</p>
   <p>{tree.confidence}: {model.decision.confidence}% · {model.decision.assistance==='guided'?tree.guided:tree.independent}</p><p className={styles.note}>{t.declared}</p>
  </>:<p>{t.noDecision}</p>}
  <details className={styles.disclosure} open><summary>{t.metrics} <small>({model.metrics.length})</small></summary><p className={styles.note}>{t.policy}</p>
  {metricSummary.total>0&&<section className={styles.changeSummary} aria-label={t.summaryTitle}>
   <h5>{t.summaryTitle}</h5>
   <dl className={styles.changeFacts}>
    <div><dt>{t.summaryIncreased}</dt><dd>{metricSummary.increased}</dd></div>
    <div><dt>{t.summaryDecreased}</dt><dd>{metricSummary.decreased}</dd></div>
    <div><dt>{t.summaryUnchanged}</dt><dd>{metricSummary.unchanged}</dd></div>
    <div><dt>{t.summaryUnavailable}</dt><dd>{metricSummary.unavailable}</dd></div>
   </dl>
   <p className={styles.note}>{t.summaryNote}</p>
  </section>}
  {model.metrics.length?<><div className={styles.scroll} role="region" aria-label={t.metrics} tabIndex={0}><table>
   <caption>{t.metrics}</caption><thead><tr><th scope="col">{t.metric}</th><th scope="col">{t.before}</th><th scope="col">{t.after}</th><th scope="col">{t.change}</th></tr></thead>
   <tbody>{metricView.items.map(row=><tr key={row.metric}><th scope="row">{metric(row.metric)}</th><td>{number(row.before)}</td><td>{number(row.after)}</td><td>{change(row.change)}</td></tr>)}</tbody>
  </table></div>
  <div className={styles.metricCards} role="list" aria-label={t.metrics}>
   {metricView.items.map(row=><div key={row.metric} className={styles.metricCard} role="listitem">
    <strong>{metric(row.metric)}</strong>
    <dl>
     <div><dt>{t.before}</dt><dd>{number(row.before)}</dd></div>
     <div><dt>{t.after}</dt><dd>{number(row.after)}</dd></div>
     <div><dt>{t.change}</dt><dd>{change(row.change)}</dd></div>
    </dl>
   </div>)}
  </div>
  {metricView.pages>1&&<nav className={styles.metricPager} aria-label={t.metricPages}>
   <Button variant="secondary" disabled={!metricView.hasPrevious} onClick={()=>setPageState(previous=>selectInspectorPage(previous,selected,'metricsPage',metricView.page-1))}>{t.metricPrevious}</Button>
   <output aria-live="polite">{t.metricVisible}: {metricView.start+1}–{metricView.end} {tree.of} {metricView.total}</output>
   <Button variant="secondary" disabled={!metricView.hasNext} onClick={()=>setPageState(previous=>selectInspectorPage(previous,selected,'metricsPage',metricView.page+1))}>{t.metricNext}</Button>
  </nav>}
  </>:<p>{t.noMetrics}</p>}
  {previews.length>0&&<details className={styles.preview}><summary>{t.visual}</summary><p className={styles.note}>{t.visualPolicy}</p>
   {previews.map(({row,bars})=><div key={row.metric} className={styles.previewItem} role="img" aria-label={metric(row.metric)+': '+t.before+' '+number(row.before)+', '+t.after+' '+number(row.after)}>
    <strong>{metric(row.metric)}</strong><small>{t.before}: {number(row.before)}</small><div className={styles.track} aria-hidden="true"><i className={styles.before} style={{left:bars.left.left+'%',width:bars.left.width+'%'}}/><span/></div>
    <small>{t.after}: {number(row.after)}</small><div className={styles.track} aria-hidden="true"><i className={styles.after} style={{left:bars.right.left+'%',width:bars.right.width+'%'}}/><span/></div>
   </div>)}
  </details>}
  </details>
  <details className={styles.disclosure} open><summary id={effectsId??(id+'-effects')}>{tree.effects} <small>({effectView.total})</small></summary>
   {effectView.items.length?<ul>{effectView.items.map(effect=><li key={effect.key}>
    {tree.effectFrom} <Button variant="secondary" onClick={()=>onCause(effect.causeSequence)}>{effect.causeSequence}</Button>; {tree.effectNow} {effect.observedSequence}
    <ul>{effect.delta.map(row=><li key={row.metric}>{metric(row.metric)}: {change(row.value)}</li>)}</ul>
   </li>)}</ul>:<p>{tree.noEffects}</p>}
   {effectView.pages>1&&<nav className={styles.effectPager} aria-label={tree.effectsPages}>
    <Button variant="secondary" disabled={!effectView.hasPrevious} onClick={()=>setPageState(previous=>selectInspectorPage(previous,selected,'effectsPage',effectView.page-1))}>{tree.effectsPrevious}</Button>
    <output aria-live="polite">{tree.effectsVisible}: {effectView.start+1}–{effectView.end} {tree.of} {effectView.total}</output>
    <Button variant="secondary" disabled={!effectView.hasNext} onClick={()=>setPageState(previous=>selectInspectorPage(previous,selected,'effectsPage',effectView.page+1))}>{tree.effectsNext}</Button>
   </nav>}
  </details>
  <h4>{t.risk}</h4>{model.risk?<div className={styles.riskPanel} role="group" aria-label={t.risk}>
   <p className={styles.riskStatus}>{riskDirection(model.risk)==='increased'?t.riskUp:
    riskDirection(model.risk)==='decreased'?t.riskDown:
    riskDirection(model.risk)==='unchanged'?t.riskSteady:t.riskUnavailable}</p>
   <dl className={styles.riskFacts}>
    <div><dt>{t.before}</dt><dd>{number(model.risk.before)}</dd></div>
    <div><dt>{t.after}</dt><dd>{number(model.risk.after)}</dd></div>
    <div><dt>{t.change}</dt><dd>{change(model.risk.change)}</dd></div>
   </dl>
  </div>:<p>{t.noRisk}</p>}<p className={styles.note}>{t.riskNote}</p>
  <h4>{t.skills}</h4><p>{t.noSkills}</p><Link prefetch={false} href="/competencies">{t.openSkills} →</Link>
  <details className={styles.disclosure}><summary>{t.alternatives} {model.current&&showChoices&&<small>({knownChoicePage.total})</small>}</summary>
   {model.current&&!showChoices?<p>{t.choicesHidden}</p>:
    model.current?(knownChoicePage.items.length?<ul className={styles.knownChoices}>{knownChoicePage.items.map(choice=><li key={choice.id}>{choice.label}</li>)}</ul>:<p>{tree.noChoices}</p>):<p>{t.noHistorical}</p>}
   {model.current&&showChoices&&knownChoicePage.pages>1&&<nav className={styles.choicePager} aria-label={tree.choicePages}>
    <Button variant="secondary" disabled={!knownChoicePage.hasPrevious||!onChoicePage} onClick={()=>onChoicePage?.(knownChoicePage.page-1)}>{tree.choicePrevious}</Button>
    <output aria-live="polite">{tree.choiceRange}: {knownChoicePage.start+1}–{knownChoicePage.end} {tree.of} {knownChoicePage.total}</output>
    <Button variant="secondary" disabled={!knownChoicePage.hasNext||!onChoicePage} onClick={()=>onChoicePage?.(knownChoicePage.page+1)}>{tree.choiceNext}</Button>
   </nav>}
  </details>
 </section>;
}
