import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../lib/admin';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {tokenHash,pgBytea} from '../../../lib/evolution/skillproof/proofs';
import {evolutionShareEnabled,parseShare,type ShareView} from '../../../lib/evolution/share-card';
import {localeContext} from '../../../lib/localization/server';
import {LANGUAGE_TAGS} from '../../../lib/localization/shared';
import {monthlyEvolutionCopy} from '../../../lib/localization/monthly-evolution';
import {competencyProvenanceCopy} from '../../../lib/localization/competency-provenance';
import styles from '../../mi-evolucion/page.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Evolución compartida · Garciloga',robots:{index:false,follow:false},referrer:'no-referrer'};
/** Public read of an opt-in share card by token hash: counts only, name only if the holder chose it. */
export default async function SharedEvolution({params}:{params:Promise<{token:string}>}){
 if(!evolutionShareEnabled())notFound();
 const {token}=await params,hash=tokenHash(token);
 const {locale}=await localeContext(),t=monthlyEvolutionCopy(locale),names=competencyProvenanceCopy(locale).names,lang=LANGUAGE_TAGS[locale];
 const ip=((await headers()).get('x-forwarded-for')??'').split(',')[0].trim()||'unknown';
 let v:ShareView={state:'not_found',snapshot:null,holder:null,expires_at:null};
 try{
  if(hash&&(await consumeRateLimit('evolution-share-view:'+ip,60,600)).allowed){
   const {data,error}=await createAdminSupabase().rpc('verify_evolution_share',{p_token_hash:pgBytea(hash)});if(!error)v=parseShare(data);
  }
 }catch{/* fail closed: not found */}
 const month=(m:string)=>new Intl.DateTimeFormat(lang,{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z'));
 return <main className={`wrap ${styles.page}`} lang={locale}>
  <header className={styles.hero}><p className={styles.eyebrow}>{t.eyebrow}</p><h1>{t.publicTitle}</h1>{v.holder&&<p translate="no">{v.holder}</p>}</header>
  <p role="status" className={styles.next}>{t.publicStates[v.state]}</p>
  {v.snapshot&&<><p className={styles.muted}>{t.publicPeriod}: {month(v.snapshot.from)} – {month(v.snapshot.to)}</p>
   <section className={styles.stats}>{[[t.evidence,v.snapshot.evidence],[t.activeMonths,v.snapshot.activeMonths],[t.levelUps,v.snapshot.levelUps],[t.competencies,v.snapshot.competencies.length]].map(([l,n])=>
    <div key={l} className={styles.stat}><strong>{n}</strong><span>{l}</span></div>)}</section>
   {v.snapshot.competencies.length>0&&<ul className={styles.chips}>{v.snapshot.competencies.map(k=><li key={k}>{names[k]}</li>)}</ul>}</>}
  <footer className={styles.footnote}><p>{t.publicDisclaimer}</p></footer>
 </main>;
}
