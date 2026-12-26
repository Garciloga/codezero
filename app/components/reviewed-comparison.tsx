import type {LearningComparison} from '../../lib/assessment-90day-comparison';
import {COMPETENCIES} from '../../lib/competency-matrix';
import {comparisonCopyFor} from '../../lib/localization/reviewed-comparison';
export default function ReviewedComparison({report,locale,unavailable}:{report:LearningComparison;locale:string;unavailable:boolean}){
 const t=comparisonCopyFor(locale);
 return <section className="inicio-card"><h2>{t.title}</h2><p className="inicio-muted">{t.note}</p>
  {unavailable?<p role="status">{t.error}</p>:report.status!=='available'?<p>{t.empty}</p>:<div style={{overflowX:'auto',maxWidth:'100%'}} tabIndex={0} role="region" aria-label={t.title}>
   <table className="inicio-table"><thead><tr><th scope="col">{t.competency}</th><th scope="col">{t.baseline}</th><th scope="col">{t.followup}</th><th scope="col">{t.delta}</th><th scope="col">{t.count}</th></tr></thead><tbody>{report.rows.map(row=><tr key={row.key}><th scope="row">{COMPETENCIES[row.key]}</th><td>{row.baseline}</td><td>{row.followup}</td><td>{row.delta>0?'+':''}{row.delta}</td><td>{row.baselineEvidence} / {row.followupEvidence}</td></tr>)}</tbody></table>
  </div>}
 </section>;
}
