import type {teamCoverage} from '../../../lib/competency-coverage';
import type {Locale} from '../../../lib/localization/shared';
import {LANGUAGE_TAGS} from '../../../lib/localization/shared';
import {competencyIntelligenceCopy,competencyProvenanceCopy} from '../../../lib/localization/competency-provenance';
import './competency-provenance.css';

/** G13 · Aggregate-only presentation: counts, denominators and bounds. No names,
 * ids, per-person rows or rankings; suppressed cells say why instead of showing 0. */
export default function CompetencyCoverage({coverage,locale}:{coverage:ReturnType<typeof teamCoverage>;locale:Locale}){
 const t=competencyIntelligenceCopy(locale).coverage,names=competencyProvenanceCopy(locale).names,lang=LANGUAGE_TAGS[locale];
 const number=new Intl.NumberFormat(lang),percent=new Intl.NumberFormat(lang,{style:'percent',maximumFractionDigits:0});
 return <section className="competency-provenance" lang={lang} aria-labelledby="competency-coverage-title">
  <h2 id="competency-coverage-title">{t.title}</h2><p>{t.intro}</p>
  <p>{t.population}: {coverage.population===null?(coverage.cells.some(c=>c.suppressed&&c.reason==='complement_too_small')?t.complement:t.suppressed):number.format(coverage.population)}</p>
  <ul>{coverage.cells.map(cell=><li key={cell.key}><strong>{names[cell.key]}</strong>: {cell.suppressed
   ?(cell.reason==='small_population'?t.suppressed:cell.reason==='complement_too_small'?t.complement:t.noTarget)
   :<>{t.range} {percent.format(cell.coverage.lower)}–{percent.format(cell.coverage.upper)} · {t.met} {number.format(cell.metTarget)} {t.denominator} {number.format(cell.denominator)} · {t.below} {number.format(cell.belowTargetReviewed)} · {t.insufficient} {number.format(cell.insufficient)} · {t.pending} {number.format(cell.pendingReview)} · {t.unavailable} {number.format(cell.unavailable)}</>}</li>)}</ul>
 </section>;
}
