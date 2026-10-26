import type {canonicalCompetencyView} from '../../../lib/detroid/competency-view';
import type {passportEvolution,passportTimeline} from '../../../lib/professional-passport';
import {passportClaim} from '../../../lib/professional-passport';
import type {Locale} from '../../../lib/localization/shared';
import {LANGUAGE_TAGS} from '../../../lib/localization/shared';
import {competencyIntelligenceCopy,competencyProvenanceCopy} from '../../../lib/localization/competency-provenance';
import './competency-provenance.css';

const LIMIT=20;
/** G6 · Server-rendered history of a snapshot already authorized by trainingPerson.
 * No extra queries, no public links, no certificate or diploma semantics. */
export default function CompetencyHistory({view,evolution,timeline,locale}:{view:ReturnType<typeof canonicalCompetencyView>;evolution:ReturnType<typeof passportEvolution>;timeline:ReturnType<typeof passportTimeline>;locale:Locale}){
 const t=competencyIntelligenceCopy(locale).history,names=competencyProvenanceCopy(locale).names,lang=LANGUAGE_TAGS[locale];
 const date=(value:string)=>new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(new Date(value));
 const number=new Intl.NumberFormat(lang);
 return <section className="competency-provenance" lang={lang} translate="no"><details><summary>{t.title}</summary>
  <p>{t.intro}</p>
  <h3>{t.evolution}</h3>
  <ul>{view.competencies.map(row=>{const series=evolution.find(e=>e.key===row.key)?.points??[];return <li key={row.key}><details><summary>{names[row.key]} · {t.claims[passportClaim(row)]}</summary>
   <ol>{series.map(point=><li key={point.at}><time dateTime={point.at}>{date(point.at)}</time>: {point.level===null?t.noLevel:`${number.format(point.level)}/4`} · {number.format(point.cases)} {t.cases}</li>)}</ol>
  </details></li>;})}</ul>
  <h3>{t.timeline}</h3>
  {timeline.length?<><ol>{timeline.slice(0,LIMIT).map(e=><li key={e.id}><time dateTime={e.observedAt}>{date(e.observedAt)}</time> · <span translate="no">{e.activityKey}</span> · {t.stages[e.stage]}
   {e.competencies.length?' · '+e.competencies.map(k=>names[k]).join(', '):''}{e.reevaluationOf?' · '+t.reevaluation:''}{e.superseded?' · '+t.superseded:''}{e.criticalErrors?' · '+t.critical:''}</li>)}</ol>
   {timeline.length>LIMIT&&<p>{t.more}</p>}</>:<p>{t.empty}</p>}
 </details></section>;
}
