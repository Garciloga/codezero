import type {PersonalAttempts} from '../../lib/detroid/attempt-list';
import type {AttemptsCopy} from '../../lib/localization/detroid-attempts';
import type {Locale} from '../../lib/localization/shared';
export default function DetroidAttemptRecords({attempts,currentId,locale,copy:t}:{attempts:PersonalAttempts['attempts'];currentId:string|null;locale:Locale;copy:AttemptsCopy}){
 const date=(value:string)=>new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(value));
 if(!attempts.length)return <p>{t.empty}</p>;
 return <ol className="detroid-attempt-cards">{attempts.map(attempt=><li key={attempt.id} data-current={currentId===attempt.id}>
  <h3>{attempt.company}</h3><p>{t.created}: <time dateTime={attempt.createdAt}>{date(attempt.createdAt)}</time></p>
  <p>{t.updated}: <time dateTime={attempt.updatedAt}>{date(attempt.updatedAt)}</time></p>
  {attempt.available?<a href={'/detroid?attempt='+encodeURIComponent(attempt.id)} aria-current={currentId===attempt.id?'page':undefined}>{currentId===attempt.id?t.current:t.open} · {attempt.company}</a>:<p>{t.unavailable}</p>}
 </li>)}</ol>;
}
