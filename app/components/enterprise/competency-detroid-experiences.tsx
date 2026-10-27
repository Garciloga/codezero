import type {readOwnPassportExperiences} from '../../../lib/detroid/passport-experiences';
import type {Locale} from '../../../lib/localization/shared';
import {LANGUAGE_TAGS} from '../../../lib/localization/shared';
import {competencyIntelligenceCopy,competencyProvenanceCopy} from '../../../lib/localization/competency-provenance';
import './competency-provenance.css';

/** G6/C2 · Own Detroid practice, grouped by case family. No commands, choices or
 * justifications are shown, and nothing here reads as a level or certificate. */
export default function CompetencyDetroidExperiences({result,locale}:{result:Awaited<ReturnType<typeof readOwnPassportExperiences>>;locale:Locale}){
 const t=competencyIntelligenceCopy(locale).experiences,names=competencyProvenanceCopy(locale).names,number=new Intl.NumberFormat(LANGUAGE_TAGS[locale]);
 if(result.supported&&!result.experiences.length)return null;
 return <section className="competency-provenance" lang={LANGUAGE_TAGS[locale]} aria-labelledby="competency-experiences-title">
  <h2 id="competency-experiences-title">{t.title}</h2><p>{t.intro}</p>
  {!result.supported?<p>{t.unsupported}</p>:<ul>{result.experiences.map(e=><li key={e.independentKey}>
   <p><strong>{t.scenario}</strong> <span translate="no">{e.scenario}</span> · {number.format(e.attempts)} {t.attempts} · {t.stage}</p>
   <p>{e.competencies.map(k=>names[k]).join(', ')} · {number.format(e.criteria.length)} {t.criteria}</p>
  </li>)}</ul>}
  {result.truncated&&<p>{t.truncated}</p>}
 </section>;
}
