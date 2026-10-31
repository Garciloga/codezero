import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {prismaManagementEnabled,corporateManagementSession} from '../../../lib/detroid/enterprise/management-server';
import {cooperativeMissionsEnabled} from '../../../lib/evolution/cooperative-mission';
import {localeContext} from '../../../lib/localization/server';
import {missionCopy,studioCopy} from '../../../lib/localization/scenario-studio';
import MissionCollaboration from './collaboration';
import styles from '../studio/page.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Misiones cooperativas · Garciloga',robots:{index:false,follow:false}};
export default async function MissionsPage(){
 if(!cooperativeMissionsEnabled()||!prismaManagementEnabled())notFound();
 const session=await corporateManagementSession();if(!session)redirect('/login');
 const context=await session.context();if(!await session.revalidate())notFound();
 const {locale}=await localeContext(),t=missionCopy(locale),s=studioCopy(locale);
 return <main className={`wrap ${styles.page}`} lang={locale}>
  <header className={styles.hero}><p className={styles.eyebrow}>{s.eyebrow}</p><h1>{t.title}</h1><p>{t.intro}</p></header>
  <MissionCollaboration locale={locale} organizations={context.organizations} copy={t} labels={{organization:s.organization,team:s.team,metricNames:s.metricNames}}/>
  <footer className={styles.footnote}><p>{t.privacy}</p><Link prefetch={false} href="/detroid/gestion">{s.openGestion}</Link></footer>
 </main>;
}
