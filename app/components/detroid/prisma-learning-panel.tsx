import Link from 'next/link';
import type {PersonalLearningView} from '../../../lib/detroid/personal-learning-view';
import type {Locale} from '../../../lib/localization/shared';
import styles from './prisma-learning-panel.module.css';
const copy={
 es:{title:'Academia y evolución profesional',notice:'Las sugerencias requieren tu decisión. No conceden competencias ni certificaciones.',next:'Próximas prácticas',empty:'No hay nuevas prácticas autorizadas para sugerir.',position:'Tu formación corresponde al puesto asignado por tu organización.',positions:'Mi puesto y formación',strengths:'Fortalezas con evidencia suficiente',gaps:'Brechas con evidencia revisada',noStrength:'Todavía no hay evidencia suficiente para identificar fortalezas.',noGap:'No hay brechas demostradas con evidencia suficiente; esto no significa que todas las capacidades estén evaluadas.',evolution:'Evolución de los últimos seis meses',month:'Mes',level:'Nivel documentado',evidence:'Casos independientes',unknown:'Evidencia insuficiente',start:'Abrir práctica',pending:'Sugerencias pendientes de revisión humana',back:'Volver a Prisma'},
 en:{title:'Academy and professional evolution',notice:'Suggestions require your decision. They do not award competencies or certifications.',next:'Next practices',empty:'No new authorized practices to suggest.',position:'Your training follows the position assigned by your organization.',positions:'My position and training',strengths:'Strengths with sufficient evidence',gaps:'Gaps supported by reviewed evidence',noStrength:'There is not enough evidence to identify strengths yet.',noGap:'No gaps demonstrated with sufficient evidence; this does not mean all capabilities have been assessed.',evolution:'Evolution over the last six months',month:'Month',level:'Documented level',evidence:'Independent cases',unknown:'Insufficient evidence',start:'Open practice',pending:'Suggestions awaiting human review',back:'Back to Prisma'},
 pt:{title:'Academia e evolução profissional',notice:'As sugestões exigem sua decisão. Não concedem competências nem certificações.',next:'Próximas práticas',empty:'Não há novas práticas autorizadas para sugerir.',position:'Sua formação corresponde ao cargo atribuído pela organização.',positions:'Meu cargo e formação',strengths:'Pontos fortes com evidência suficiente',gaps:'Lacunas com evidência revisada',noStrength:'Ainda não há evidência suficiente para identificar pontos fortes.',noGap:'Não há lacunas demonstradas com evidência suficiente; isso não significa que todas as capacidades foram avaliadas.',evolution:'Evolução dos últimos seis meses',month:'Mês',level:'Nível documentado',evidence:'Casos independentes',unknown:'Evidência insuficiente',start:'Abrir prática',pending:'Sugestões aguardando revisão humana',back:'Voltar ao Prisma'},
 fr:{title:'Académie et évolution professionnelle',notice:'Les suggestions nécessitent votre décision. Elles ne confèrent ni compétences ni certifications.',next:'Prochaines pratiques',empty:'Aucune nouvelle pratique autorisée à suggérer.',position:'Votre formation correspond au poste attribué par votre organisation.',positions:'Mon poste et ma formation',strengths:'Points forts suffisamment étayés',gaps:'Écarts étayés par des preuves examinées',noStrength:'Les preuves sont encore insuffisantes pour identifier des points forts.',noGap:'Aucun écart démontré avec des preuves suffisantes ; cela ne signifie pas que toutes les capacités ont été évaluées.',evolution:'Évolution des six derniers mois',month:'Mois',level:'Niveau documenté',evidence:'Cas indépendants',unknown:'Preuves insuffisantes',start:'Ouvrir la pratique',pending:'Suggestions en attente de révision humaine',back:'Retour à Prisma'},
};
/** Server component. Only the public, owner-authorized learning DTO is rendered;
 * written answers, reviewer identities and source evidence IDs stay on server. */
export default function PrismaLearningPanel({view,locale}:{view:PersonalLearningView;locale:Locale}){
 const t=copy[locale],month=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'});
 return <div className={styles.root} lang={locale}>
  <header><p>GARCILOGA · PRISMA</p><h1>{t.title}</h1><p>{t.notice}</p><Link className="btn secondary" href="/detroid/experiencia">{t.back}</Link></header>
  <section className={styles.card} aria-labelledby="prisma-academy-next"><h2 id="prisma-academy-next">{t.next}</h2>
   {view.academy.status==='assigned_position_required'?<><p>{t.position}</p><Link href="/positions">{t.positions}</Link></>:
    view.academy.next.length?<ul>{view.academy.next.map(step=><li key={step.activityId}><h3>{step.title}</h3><Link className="btn" href={step.href}>{t.start}</Link></li>)}</ul>:<p role="status">{t.empty}</p>}
   {view.academy.pendingReview!==null&&view.academy.pendingReview>0&&<p>{t.pending}: {view.academy.pendingReview}</p>}
  </section>
  <div className={styles.grid}>
   <section className={styles.card}><h2>{t.strengths}</h2>{view.strengths.length?<ul>{view.strengths.map(row=><li key={row.key}>{row.name} · {t.level}: {row.level}</li>)}</ul>:<p>{t.noStrength}</p>}</section>
   <section className={styles.card}><h2>{t.gaps}</h2>{view.gaps.length?<ul>{view.gaps.map(row=><li key={row.key}>{row.name} · {row.level} / {row.required}</li>)}</ul>:<p>{t.noGap}</p>}</section>
  </div>
  <section className={styles.card}><h2>{t.evolution}</h2>{view.evolution.map(row=><details key={row.key}>
   <summary>{row.name}</summary><div className={styles.table}><table><caption>{row.name}</caption><thead><tr><th scope="col">{t.month}</th><th scope="col">{t.level}</th><th scope="col">{t.evidence}</th></tr></thead>
    <tbody>{row.points.map(point=><tr key={point.at}><th scope="row"><time dateTime={point.at}>{month.format(new Date(point.at))}</time></th><td>{point.level??t.unknown}</td><td>{point.evidenceCount}</td></tr>)}</tbody>
   </table></div>
  </details>)}</section>
 </div>;
}
