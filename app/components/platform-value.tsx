import Link from 'next/link';
import {localeContext} from '../../lib/localization/server';
import {PLATFORM_VALUE,dashboardValue,type ValueLocale,type ValueView} from '../../lib/platform-value';
import styles from './platform-value.module.css';

/** Server-rendered editorial content: no tracking, new data readers or client bundle. */
export default async function PlatformValue(){
 const {locale}=await localeContext(),copy=PLATFORM_VALUE[locale];
 return <section className={'public-section '+styles.section} aria-labelledby="platform-value-title">
  <h2 id="platform-value-title">{copy.title}</h2><p className={styles.intro}>{copy.intro}</p>
  <div className={styles.grid+' gds-carousel'}>{copy.items.map(item=><article className={styles.card} key={item.title}>
   <h3>{item.title}</h3><p>{item.detail}</p><p className={styles.benefit}>{item.value}</p>
   <Link prefetch={false} className={styles.action} href={item.href}>{copy.action}<span className={styles.srOnly}>: {item.title}</span> →</Link>
  </article>)}</div><p className={styles.note}>{copy.note}</p>
 </section>;
}

export function DashboardValue({view,locale='es',base=''}:{view:ValueView;locale?:ValueLocale;base?:string}){
 const copy=dashboardValue(view,locale,base);
 if(!copy)return null;
 return <details className={styles.dashboard} data-platform-value={view}>
  <summary>{copy.summary}</summary><div className={styles.body}>
   <div className={styles.grid+' gds-carousel'}>{copy.items.map(item=><article className={styles.card} key={item.href}>
    <h3>{item.title}</h3><p>{item.detail}</p><Link prefetch={false} className={styles.action} href={item.href}>{copy.action}<span className={styles.srOnly}>: {item.title}</span> →</Link>
   </article>)}</div><p className={styles.note}>{copy.note}</p>
  </div>
 </details>;
}
