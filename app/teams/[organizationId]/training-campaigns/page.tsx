import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {accountNavigation} from '../../../../lib/organization-server';
import {localeContext} from '../../../../lib/localization/server';
import {courseAssignmentsEnabled} from '../../../../lib/course-assignments';
import {courseAssignmentContext} from '../../../../lib/course-assignments-server';
import {trainingCampaigns} from '../../../../lib/growth-suite/training-campaigns';
import {isUuid} from '../../../../lib/workspace-sandbox';
import styles from '../../../suite-desarrollo/suite.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'Training Campaigns | Garciloga',robots:{index:false,follow:false}};
const copy={
 es:{title:'Training Campaigns',intro:'Campañas de formación sobre asignaciones reales: cursos, fechas y progreso de lectura del equipo al que puedes acceder.',total:'Asignaciones visibles',done:'Completadas',overdue:'Vencidas',none:'No hay asignaciones visibles para formar campañas.',month:'Mes objetivo',course:'Curso',activity:'Asignadas',progress:'Lecciones leídas',manage:'Gestionar cursos y asignaciones',plans:'Planes de formación',back:'Diez módulos',notice:'Los datos son formativos. Esta vista no envía correos, no crea campañas automáticas, no equivale a una certificación y no revela resultados de equipos ajenos.'},
 en:{title:'Training Campaigns',intro:'Training campaigns grounded in existing course assignments, deadlines and authorized team reading progress.',total:'Visible assignments',done:'Completed',overdue:'Overdue',none:'No visible assignments to group into campaigns.',month:'Target month',course:'Course',activity:'Assigned',progress:'Lessons read',manage:'Manage course assignments',plans:'Training plans',back:'Ten modules',notice:'These are learning metrics. No email is sent and no automatic campaign is created. Reading progress is not certification or employee ranking.'},
 pt:{title:'Training Campaigns',intro:'Campanhas de formação baseadas em atribuições reais, prazos e progresso autorizado.',total:'Atribuições visíveis',done:'Concluídas',overdue:'Atrasadas',none:'Não há atribuições visíveis.',month:'Mês objetivo',course:'Curso',activity:'Atribuídas',progress:'Lições lidas',manage:'Gerenciar atribuições',plans:'Planos de formação',back:'Dez módulos',notice:'Dados de aprendizagem. Não são enviados e-mails e não há campanhas automáticas ou certificações.'},
 fr:{title:'Training Campaigns',intro:'Campagnes de formation fondées sur les cours attribués, échéances et progrès autorisés.',total:'Affectations visibles',done:'Terminées',overdue:'En retard',none:'Aucune affectation visible.',month:'Mois cible',course:'Cours',activity:'Attribuées',progress:'Leçons lues',manage:'Gérer les affectations',plans:'Plans de formation',back:'Dix modules',notice:'Indicateurs pédagogiques seulement. Aucun courriel ou campagne automatique, ni certification.'}
} as const;
export default async function TrainingCampaignsPage({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params;if(!isUuid(org)||!courseAssignmentsEnabled())notFound();
 const account=await accountNavigation();if(!account)redirect('/login');if(account.profile?.status!=='active')redirect('/profile');
 const mine=account.organizations.find(o=>o.organization_id===org);if(!mine)notFound();
 const c=await courseAssignmentContext(org);if(!c)redirect('/dashboard');
 const {locale}=await localeContext(),t=copy[locale];
 const rows=trainingCampaigns(c.assignments);
 const number=(v:number)=>new Intl.NumberFormat({es:'es-MX',en:'en-US',pt:'pt-BR',fr:'fr-FR'}[locale]).format(v);
 const total=rows.reduce((n,c)=>n+c.assigned,0),done=rows.reduce((n,c)=>n+c.completed,0),overdue=rows.reduce((n,c)=>n+c.overdue,0);
 return <main className={'wrap '+styles.page}>
  <header className={styles.hero}><span className={styles.eyebrow}>GARCILOGA · CORPORATE LEARNING</span><h1>{t.title}</h1><p>{t.intro}</p><Link prefetch={false} href="/suite-desarrollo">{t.back} →</Link></header>
  <section className={styles.metrics} aria-label={t.title}><div><strong>{number(total)}</strong><span>{t.total}</span></div><div><strong>{number(done)}</strong><span>{t.done}</span></div><div><strong>{number(overdue)}</strong><span>{t.overdue}</span></div></section>
  <section className={styles.panel}><h2>{t.course} · {t.month}</h2>
   {rows.length?<ul className={styles.focus}>{rows.map(row=><li key={row.id}><strong>{row.title} · {row.month}</strong><small>{t.activity}: {number(row.assigned)} · {t.done}: {number(row.completed)} · {t.overdue}: {number(row.overdue)}</small><small>{t.progress}: {number(row.lessonsRead)} / {number(row.lessonsTotal)}</small></li>)}</ul>:<p className={styles.muted}>{t.none}</p>}
  </section>
  <nav className={styles.actions}><Link href={'/teams/'+org+'/courses'} prefetch={false}>{t.manage}</Link><Link href={'/teams/'+org+'/plans'} prefetch={false}>{t.plans}</Link></nav>
  <p className={styles.footnote}>{t.notice}</p>
 </main>;
}
