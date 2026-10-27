import type {relatedPositions} from '../../../lib/competency-registry';
import type {Locale} from '../../../lib/localization/shared';
import {LANGUAGE_TAGS} from '../../../lib/localization/shared';
import {competencyIntelligenceCopy,competencyProvenanceCopy} from '../../../lib/localization/competency-provenance';
import './competency-provenance.css';

/** G6 · Related roles by shared focus; states come only from the canonical view. */
export default function CompetencyTransfer({related,titles,hrefFor,locale}:{related:ReturnType<typeof relatedPositions>;titles:Record<string,string>;hrefFor:(positionKey:string)=>string;locale:Locale}){
 if(!related.length)return null;
 const t=competencyIntelligenceCopy(locale).transfer,names=competencyProvenanceCopy(locale).names;
 return <section className="competency-provenance" lang={LANGUAGE_TAGS[locale]} aria-labelledby="competency-transfer-title">
  <h2 id="competency-transfer-title">{t.title}</h2><p>{t.intro}</p>
  <ul>{related.map(r=><li key={r.positionKey}><h3>{titles[r.positionKey]??r.positionKey}</h3>
   <ul>{r.competencies.map(c=><li key={c.key}>{names[c.key]}: {t.states[c.state]}</li>)}</ul>
   <a className="gx-text-link" href={hrefFor(r.positionKey)}>{t.explore}</a></li>)}</ul>
 </section>;
}
