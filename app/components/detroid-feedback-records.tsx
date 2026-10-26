import type {AcademicReview} from '../../lib/detroid/academic-feedback';
import type {FeedbackCopy} from '../../lib/localization/detroid-feedback';
import type {Locale} from '../../lib/localization/shared';
export default function DetroidFeedbackRecords({reviews,older,locale,copy:t}:{reviews:AcademicReview[];older:boolean;locale:Locale;copy:FeedbackCopy}){
 if(!reviews.length)return <p>{t.none}</p>;
 return <ol>{reviews.map((review,index)=><li key={review.id}>
  <h5>{!older&&index===0?t.current:t.historical}</h5>
  <p>{t.date}: <time dateTime={review.reviewedAt}>{new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(review.reviewedAt))}</time></p>
  <blockquote style={{whiteSpace:'pre-wrap'}} translate="no">{review.feedback||t.noComment}</blockquote>
  <p>{t.assistance}: {t.assistanceNames[review.assistance]}</p><p>{t.rubric}: {review.rubricVersion}</p>
  {review.criticalErrors.length?<><p>{t.errors}</p><ul>{review.criticalErrors.map(error=><li key={error}>{t.errorNames[error]}</li>)}</ul></>:<p>{t.noErrors}</p>}
 </li>)}</ol>;
}
