import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {accountNavigation} from '../../../lib/organization-server';
import {roleTrainingEnabled} from '../../../lib/role-training-server';
import {naraCareerEnabled} from '../../../lib/nara-career/router';
import {localeContext} from '../../../lib/localization/server';
import {naraCareerCopy} from '../../../lib/localization/nara-career';
import NaraCareerChat from './chat';
import styles from '../../detroid/conversaciones/page.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Nara · Desarrollo profesional · Garciloga',robots:{index:false,follow:false}};
export default async function NaraCareerPage(){
 if(!naraCareerEnabled()||!roleTrainingEnabled())notFound();
 const account=await accountNavigation();if(!account)redirect('/login');
 const {locale}=await localeContext(),t=naraCareerCopy(locale);
 return <main className={`wrap ${styles.page}`} lang={locale}>
  <header className={styles.hero}><p className={styles.eyebrow}>GARCILOGA · NARA</p><h1>{t.title}</h1><p>{t.intro}</p></header>
  {/* Two functionally separate modes: this page is Development; Support stays in the existing help flow. */}
  <nav aria-label="Nara" className={styles.difficulty}><span aria-current="page"><b>{t.modeCareer}</b></span><Link prefetch={false} href="/help">{t.modeSupport}</Link></nav>
  <NaraCareerChat copy={t} locale={locale}/>
  <footer className={styles.footnote}><p>{t.privacy}</p></footer>
 </main>;
}
