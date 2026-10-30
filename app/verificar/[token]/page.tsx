import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../lib/admin';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {parseVerification,skillproofLinksEnabled,tokenHash,pgBytea,type Verification} from '../../../lib/evolution/skillproof/proofs';
import type {CompetencyKey} from '../../../lib/competency-matrix';
import {localeContext} from '../../../lib/localization/server';
import {LANGUAGE_TAGS} from '../../../lib/localization/shared';
import {skillproofCopy} from '../../../lib/localization/skillproof';
import {competencyProvenanceCopy} from '../../../lib/localization/competency-provenance';
import styles from '../../impacto/page.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Verificación SkillProof · Garciloga',robots:{index:false,follow:false},referrer:'no-referrer'};
/**
 * Public, read-only verification. The token is hashed before lookup; only the hash exists in the
 * database. The function returns what the holder chose to share (competency, dates, organization,
 * display name) and never ids, evidence content or other proofs.
 */
export default async function VerifyPage({params}:{params:Promise<{token:string}>}){
 if(!skillproofLinksEnabled())notFound();
 const {token}=await params,hash=tokenHash(token);
 const {locale}=await localeContext(),t=skillproofCopy(locale),names=competencyProvenanceCopy(locale).names,lang=LANGUAGE_TAGS[locale];
 const ip=((await headers()).get('x-forwarded-for')??'').split(',')[0].trim()||'unknown';
 let result:Verification={state:'not_found'};
 // Fail closed to "not found" if the rate limiter or database is unavailable; never a 500 on a public page.
 try{
  if(hash&&(await consumeRateLimit('skillproof-verify:'+ip,60,600)).allowed){
   const {data,error}=await createAdminSupabase().rpc('verify_skillproof_link',{p_token_hash:pgBytea(hash)});
   if(!error)result=parseVerification(data);
  }
 }catch{result={state:'not_found'};}
 const date=(d?:string)=>d?new Intl.DateTimeFormat(lang,{dateStyle:'long'}).format(new Date(d)):'—';
 return <main className={`wrap ${styles.page}`} lang={locale} style={{maxWidth:640}}>
  <header className={styles.hero}><p className={styles.eyebrow}>{t.eyebrow}</p><h1>{t.verifyTitle}</h1></header>
  <section className={styles.card} data-state={result.state}>
   <p className={styles.badge} role="status">{result.state==='valid'?'✓ ':''}{t.verifyStates[result.state]}</p>
   {result.state!=='not_found'&&<dl className={styles.compare}>
    <div><dt>{t.verifyCompetency}</dt><dd><strong>{result.competency?names[result.competency as CompetencyKey]:'—'}</strong></dd></div>
    <div><dt>{t.verifyHolder}</dt><dd translate="no">{result.holder??'—'}</dd></div>
    <div><dt>{t.verifyOrg}</dt><dd translate="no">{result.organization??'—'}</dd></div>
    <div><dt>{t.verifyApproved}</dt><dd>{date(result.approved_at)}</dd></div>
    <div><dt>{t.verifyEvidence}</dt><dd>{result.evidence_count??'—'}</dd></div>
    <div><dt>{t.verifyExpires}</dt><dd>{date(result.expires_at)}</dd></div>
   </dl>}
  </section>
  <footer className={styles.footnote}>{t.verifyDisclaimer}</footer>
 </main>;
}
