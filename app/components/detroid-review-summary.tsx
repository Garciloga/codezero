import type {AcademicEvidenceReceipt} from '../../lib/detroid/academic-evidence';
import type {SubmissionCopy} from '../../lib/localization/detroid-submission';
import type {Locale} from '../../lib/localization/shared';

/** Reflect only the authorized academic receipt; review is never a competency score. */
export default function DetroidReviewSummary({receipt,locale,copy:t}:{receipt:AcademicEvidenceReceipt;locale:Locale;copy:SubmissionCopy}){
 return <aside className="detroid-review-summary" aria-label={t.title}>
  <h4>{t.recorded}</h4>
  <p className="detroid-review-state">{receipt.reviewState==='reviewed'?t.reviewed:t.pending}</p>
  <p>{t.submittedAt}: <time dateTime={receipt.submittedAt}>{new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(receipt.submittedAt))}</time></p>
  <p>{t.notApproval}</p>
 </aside>;
}
