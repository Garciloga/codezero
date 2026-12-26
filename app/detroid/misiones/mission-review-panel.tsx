import Link from 'next/link';
import type {Locale} from '../../../lib/localization/shared';
import type {CollaborationSummary} from '../../../lib/evolution/cooperative-mission';
import {cooperativeMissionReview} from '../../../lib/evolution/mission-review';
import {missionReviewCopy} from '../../../lib/evolution/mission-review-copy';
import styles from './mission-review.module.css';

export default function MissionReviewPanel({summary,locale}:{summary:CollaborationSummary;locale:Locale}){
 let review:ReturnType<typeof cooperativeMissionReview>;
 try{review=cooperativeMissionReview(summary);}catch{return null;}
 const c=missionReviewCopy(locale,review.recommendation);
 return <section className={styles.panel} aria-label={c.title}>
  <header className={styles.header}><p>{c.eyebrow}</p><h2>{c.title}</h2></header>
  <div className={styles.metrics}>
   <div><strong>{review.participatingRoles}<small>/{review.assignedRoles}</small></strong><span>{c.roleCoverage}</span></div>
   <div><strong>{review.decisions}</strong><span>{c.decisions}</span></div>
   <div><strong>{review.handoffs}</strong><span>{c.handoffs}</span></div>
   <div><strong>{review.crossRoleConsequences}</strong><span>{c.cross}</span></div>
  </div>
  <div className={styles.next}>
   <div><p>{c.next}</p><h3>{c.recommendation[0]}</h3><span>{c.recommendation[1]}</span></div>
   <Link href="/detroid/gestion" prefetch={false}>{c.action} →</Link>
  </div>
  <p className={styles.notice}>{c.notice}</p>
 </section>;
}
