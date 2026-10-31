import Link from 'next/link';
import {redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {localeContext} from '../../lib/localization/server';
import OneOnOneDraft from './draft';
import styles from '../suite-desarrollo/suite.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'One-on-One · Garciloga',robots:{index:false,follow:false}};
const copy={
 es:{head:'One-on-One · conversaciones de desarrollo',desc:'Prepara una conversación estructurada con tu líder o colaborador. Habla de evidencias, necesidades y acuerdos; sin clasificar personas.',btn:'Abrir feedback autorizado',back:'Volver a los diez módulos',note:'Esta herramienta es solo una agenda privada. Para registrar una evaluación, feedback o mentoría interna utiliza el módulo empresarial autorizado.'},
 en:{head:'One-on-One · development conversations',desc:'Prepare structured conversations with evidence, support needs and proposed agreements, without ranking people.',btn:'Open authorized feedback',back:'Back to the ten modules',note:'This is a private agenda only. Use your authorized company feedback workflow to request formal feedback.'},
 pt:{head:'One-on-One · conversas de desenvolvimento',desc:'Prepare conversas sobre evidências, apoio e acordos, sem classificar pessoas.',btn:'Abrir feedback autorizado',back:'Voltar aos dez módulos',note:'Apenas uma agenda privada. Use o fluxo empresarial autorizado para registrar feedback.'},
 fr:{head:'One-on-One · entretiens de développement',desc:'Préparez une conversation sur les preuves, besoins et accords, sans classer les personnes.',btn:'Ouvrir les retours autorisés',back:'Retour aux dix modules',note:'Uniquement une trame privée. Utilisez les retours d’entreprise autorisés pour enregistrer un échange.'}
} as const;
export default async function OneOnOnePage(){
 const account=await accountNavigation();if(!account)redirect('/login');if(account.profile?.status!=='active')redirect('/profile');
 const {locale}=await localeContext(),t=copy[locale],org=account.organization?.organization_id??null;
 return <main className={'wrap '+styles.page}>
  <header className={styles.hero}><span className={styles.eyebrow}>GARCILOGA · ONE-ON-ONE</span><h1>{t.head}</h1><p>{t.desc}</p><Link href="/suite-desarrollo" prefetch={false}>{t.back} →</Link></header>
  <OneOnOneDraft locale={locale}/>
  {org&&<nav className={styles.actions}><Link href={'/teams/'+org+'/feedback'} prefetch={false}>{t.btn} →</Link></nav>}
  <p className={styles.footnote}>{t.note}</p>
 </main>;
}
