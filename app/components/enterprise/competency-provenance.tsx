import type {canonicalCompetencyView} from '../../../lib/detroid/competency-view';
import type {Locale} from '../../../lib/localization/shared';
import {LANGUAGE_TAGS} from '../../../lib/localization/shared';
import {competencyIntelligenceCopy,competencyProvenanceCopy} from '../../../lib/localization/competency-provenance';
import {LEVEL_SEMANTICS} from '../../../lib/competency-matrix';
import './competency-provenance.css';

/** Server-rendered presentation of a snapshot already authorized by trainingPerson.
 * No extra queries, new scores, client cache or public evidence links. */
export default function CompetencyProvenance({view,locale,evidencePath}:{view:ReturnType<typeof canonicalCompetencyView>;locale:Locale;evidencePath:'/competencies'|''}){
 const t=competencyProvenanceCopy(locale),lang=LANGUAGE_TAGS[locale];
 const date=(value:string)=>new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(new Date(value));
 const number=new Intl.NumberFormat(lang),levels=competencyIntelligenceCopy(locale).levels;
 return <section className="competency-provenance" lang={lang} translate="no"><details><summary>{t.title}</summary>
  <p>{t.intro}</p><p>{view.context.kind==='individual'?t.individual:t.organization}</p>
  <p>{t.readAt}: <time dateTime={view.readAt}>{date(view.readAt)}</time>. {view.profileVersion===null?t.noProfile:`${t.profile}: ${number.format(view.profileVersion)}`}</p>
  <ul>{view.competencies.map(row=><li key={row.key}><details><summary>{t.names[row.key]} · {row.coverageState==='sufficient'?t.sufficient:row.coverageState==='pending_review'?t.pending:t.insufficient}</summary>
   <dl><div><dt>{t.validated}</dt><dd>{row.validatedLevel===null?t.unknown:`${number.format(row.validatedLevel)}/4`}</dd></div>
    <div><dt>{t.provisional}</dt><dd>{row.provisionalLevel===null?t.noSignal:`${number.format(row.provisionalLevel)}/4`}</dd></div>
    <div><dt>{t.required}</dt><dd>{row.requiredLevel===null?t.noProfile:`${number.format(row.requiredLevel)}/4`}</dd></div>
    <div><dt>{t.observations}</dt><dd>{number.format(row.evidenceCount)}</dd></div><div><dt>{t.cases}</dt><dd>{number.format(row.independentCaseCount)}</dd></div>
    <div><dt>{t.review}</dt><dd>{row.lastReviewedAt?<time dateTime={row.lastReviewedAt}>{date(row.lastReviewedAt)}</time>:t.noReview}</dd></div>
   </dl>{row.sourceRefs.length?<ol>{row.sourceRefs.map((ref,index)=><li key={ref}><a href={evidencePath+'#evidence-'+encodeURIComponent(ref)}>{t.evidence} {number.format(index+1)}</a></li>)}</ol>:<p>{t.noSources}</p>}
  </details></li>)}</ul>
  <dl>{LEVEL_SEMANTICS.map(l=><div key={l.level}><dt>{number.format(l.level)}</dt><dd>{levels[l.meaning]}</dd></div>)}</dl>
 </details></section>;
}
