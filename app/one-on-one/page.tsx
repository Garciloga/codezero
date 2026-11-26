import {redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {localeContext} from '../../lib/localization/server';
import OneOnOneDraft from './draft';
import {growthAdvancedEnabled} from '../../lib/growth-suite/advanced-feature';
import styles from '../suite-desarrollo/suite.module.css';
import {Button,TextArea} from '../ui';
import design from './one-on-one.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'One-on-One · Garciloga',robots:{index:false,follow:false}};
const copy={
 es:{begin:'Solicitar feedback 180° para la próxima conversación',focus:'Tema y situación que quiero revisar con mi líder',send:'Enviar solicitud de feedback',hint:'Se registra mediante el flujo autorizado de feedback. Requiere tener un líder asignado; no programa automáticamente una reunión.',plan:'Ver acuerdos y planes de desarrollo',head:'One-on-One · conversaciones de desarrollo',desc:'Prepara una conversación estructurada con tu líder o colaborador. Habla de evidencias, necesidades y acuerdos; sin clasificar personas.',btn:'Abrir feedback autorizado',back:'Volver a los diez módulos',note:'Esta herramienta es solo una agenda privada. Para registrar una evaluación, feedback o mentoría interna utiliza el módulo empresarial autorizado.'},
 en:{begin:'Request 180° feedback for our next conversation',focus:'Topic and scenario to discuss with my manager',send:'Request feedback',hint:'Uses the existing authorized feedback workflow. A manager must be assigned; no meeting is scheduled automatically.',plan:'View development goals and agreements',head:'One-on-One · development conversations',desc:'Prepare structured conversations with evidence, support needs and proposed agreements, without ranking people.',btn:'Open authorized feedback',back:'Back to the ten modules',note:'This is a private agenda only. Use your authorized company feedback workflow to request formal feedback.'},
 pt:{begin:'Solicitar feedback 180° para a próxima conversa',focus:'Tema e situação para conversar com o líder',send:'Solicitar feedback',hint:'Usa o fluxo de feedback autorizado e exige líder atribuído. Não agenda reuniões.',plan:'Ver acordos e planos de desenvolvimento',head:'One-on-One · conversas de desenvolvimento',desc:'Prepare conversas sobre evidências, apoio e acordos, sem classificar pessoas.',btn:'Abrir feedback autorizado',back:'Voltar aos dez módulos',note:'Apenas uma agenda privada. Use o fluxo empresarial autorizado para registrar feedback.'},
 fr:{begin:'Demander un retour 180° pour notre prochain entretien',focus:'Sujet et situation à discuter avec mon responsable',send:'Demander un retour',hint:'Utilise le processus autorisé de feedback et nécessite un responsable. Ne planifie pas de réunion automatiquement.',plan:'Voir les accords et plans de développement',head:'One-on-One · entretiens de développement',desc:'Préparez une conversation sur les preuves, besoins et accords, sans classer les personnes.',btn:'Ouvrir les retours autorisés',back:'Retour aux dix modules',note:'Uniquement une trame privée. Utilisez les retours d’entreprise autorisés pour enregistrer un échange.'}
} as const;
export default async function OneOnOnePage(){
 const account=await accountNavigation();if(!account)redirect('/login');if(account.profile?.status!=='active')redirect('/profile');
 const {locale}=await localeContext(),t=copy[locale],org=account.organization?.organization_id??null;
 return <main className={'wrap '+styles.page+' '+design.page}>
  <header className={styles.hero+' '+design.hero}><span className={styles.eyebrow}>GARCILOGA · ONE-ON-ONE</span><h1>{t.head}</h1><p>{t.desc}</p><Button variant="ghost" href="/suite-desarrollo">{t.back} →</Button></header>
  <OneOnOneDraft locale={locale}/>
  {org&&<section className={styles.panel+' '+design.panel} aria-label={t.begin}>
    <h2>{t.begin}</h2><p className={styles.muted}>{t.hint}</p>
    <form method="post" action="/api/teams/feedback" className={styles.form+' '+design.form}>
     <input type="hidden" name="organization_id" value={org}/>
     <input type="hidden" name="action" value="start"/><input type="hidden" name="kind" value="180"/>
     <input type="hidden" name="days" value="14"/>
     <TextArea label={t.focus} mark="required" minLength={10} maxLength={500} name="focus" rows={3}/>
     <Button type="submit">{t.send}</Button>
    </form>
   </section>}
  {org&&growthAdvancedEnabled()&&<nav className={design.actions}><Button variant="secondary" href={'/teams/'+org+'/one-on-ones'}>Reuniones y acuerdos con aceptación bilateral →</Button></nav>}
  {org&&<nav className={design.actions}><Button variant="secondary" href={'/teams/'+org+'/feedback'}>{t.btn} →</Button><Button variant="secondary" href={'/plan-90?organization_id='+org}>{t.plan} →</Button></nav>}
  <p className={styles.footnote}>{t.note}</p>
 </main>;
}
