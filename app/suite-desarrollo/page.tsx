import Link from 'next/link';
import {redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {localeContext} from '../../lib/localization/server';
import {conversationEnabled} from '../../lib/prisma-conversation/model';
import {roleTrainingEnabled} from '../../lib/role-training-server';
import {workspaceEnabled} from '../../lib/workspace-sandbox';
import {courseAssignmentsEnabled} from '../../lib/course-assignments';
import {toolLabsEnabled} from '../../lib/tool-labs';
import {growthSuiteModules} from '../../lib/growth-suite/catalog';
import styles from './suite.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Desarrollo integral | Garciloga',robots:{index:false,follow:false}};
const copy={
 es:{eyebrow:'GARCILOGA · DESARROLLO INTEGRAL',title:'Diez herramientas, un solo camino',intro:'Conecta el desarrollo personal y empresarial usando las rutas, evidencias y permisos reales de Garciloga.',available:'Abrir módulo',inactive:'Deshabilitado en este entorno',restricted:'No disponible para tu rol o empresa',personal:'Para tu desarrollo',company:'Para tu organización',back:'Volver a Inicio',note:'Esta es una integración de funcionalidades existentes y nuevas herramientas de planificación. No crea automáticamente campañas, mentorías, reuniones ni proyectos, y no cambia permisos. Algunas funciones requieren el plan o las opciones habilitadas por tu empresa.'},
 en:{eyebrow:'GARCILOGA · DEVELOPMENT SUITE',title:'Ten tools, one path',intro:'Connect personal and corporate development with real evidence, existing learning routes and scoped permissions.',available:'Open module',inactive:'Disabled in this environment',restricted:'Unavailable for your role or organization',personal:'Personal development',company:'For your organization',back:'Back to Home',note:'This hub integrates existing workflows and new planning tools. It does not create campaigns, mentors, meetings or projects automatically or change permissions. Some features require organization access.'},
 pt:{eyebrow:'GARCILOGA · DESENVOLVIMENTO INTEGRAL',title:'Dez ferramentas, um caminho',intro:'Conecte o desenvolvimento pessoal e empresarial usando evidências reais e permissões existentes.',available:'Abrir módulo',inactive:'Desabilitado neste ambiente',restricted:'Não disponível para seu cargo ou empresa',personal:'Desenvolvimento pessoal',company:'Para sua organização',back:'Voltar ao Início',note:'Integra fluxos existentes e novas ferramentas de planejamento. Não cria campanhas, mentorias ou projetos automaticamente nem altera permissões.'},
 fr:{eyebrow:'GARCILOGA · DÉVELOPPEMENT INTÉGRAL',title:'Dix outils, un seul parcours',intro:'Reliez développement personnel et entreprise grâce aux preuves et autorisations réelles.',available:'Ouvrir le module',inactive:'Désactivé dans cet environnement',restricted:'Indisponible pour votre rôle ou organisation',personal:'Développement personnel',company:'Pour votre organisation',back:'Retour à l’accueil',note:'Ce portail intègre les parcours existants et de nouveaux outils de planification. Il ne crée pas de campagnes, mentorats ou projets automatiquement et ne modifie aucune autorisation.'}
} as const;
export default async function IntegratedGrowthSuite(){
 const account=await accountNavigation();if(!account)redirect('/login');
 if(account.profile?.status!=='active')redirect('/profile');
 const {locale}=await localeContext(),t=copy[locale],org=account.organization;
 const modules=growthSuiteModules({organizationId:org?.organization_id??null,role:org?.role??null,
  academy:workspaceEnabled(),conversations:conversationEnabled(),onboarding:toolLabsEnabled(),
  impact:workspaceEnabled(),mobility:roleTrainingEnabled(),courses:courseAssignmentsEnabled(),
  portfolio:workspaceEnabled()},locale);
 return <main className={'wrap '+styles.page}>
  <header className={styles.hero}><span className={styles.eyebrow}>{t.eyebrow}</span><h1>{t.title}</h1><p>{t.intro}</p><Link href="/inicio" prefetch={false}>{t.back} →</Link></header>
  {(['personal','company'] as const).map(group=><section className={styles.panel} aria-label={group==='personal'?t.personal:t.company} key={group}>
   <h2>{group==='personal'?t.personal:t.company}</h2>
   <div className={styles.catalog}>{modules.filter(m=>m.group===group).map(m=><article className={styles.module} key={m.id} data-module={m.id} data-status={m.status}>
    <div className={styles.moduleTop}><span className={styles.number}>{String(m.number).padStart(2,'0')}</span><h3>{m.name}</h3></div>
    <p>{m.detail}</p><small>{m.disclosure}</small>
    {m.href?<Link href={m.href} prefetch={false} className={styles.moduleAction}>{t.available} →</Link>:
     <span role="status" className={styles.unavailable}>{m.status==='inactive'?t.inactive:t.restricted}</span>}
   </article>)}</div>
  </section>)}
  <p className={styles.footnote}>{t.note}</p>
 </main>;
}
