import Link from 'next/link';
import {smartWelcomeCopy,smartWelcomeDecision,type WelcomeLocale,type WelcomeSignals} from '../../lib/smart-welcome';
import styles from './smart-welcome-brief.module.css';

/** Role-aware guidance based solely on the already-authorized home projection. */
export default function SmartWelcomeBrief({signals,locale}:{signals:WelcomeSignals;locale:WelcomeLocale}){
 const selected=smartWelcomeDecision(signals);
 const text=smartWelcomeCopy(locale,selected.reason);
 return <section className={styles.root} aria-label={text.eyebrow} data-smart-welcome={selected.reason}>
  <div className={styles.copy}>
   <p className={styles.eyebrow}>{text.eyebrow} · {text.guide}</p>
   <h2>{text.title}</h2>
   <p>{text.detail}</p>
   <small>{text.context}</small>
  </div>
  <Link prefetch={false} className={styles.action} href={selected.href}>{text.action} <span aria-hidden="true">→</span></Link>
 </section>;
}
