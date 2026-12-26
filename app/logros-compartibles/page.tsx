import Link from 'next/link';
import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {createServerSupabase} from '../../lib/supabase-server';
import {roleTrainingEnabled,trainingPerson} from '../../lib/role-training-server';
import {evolutionMonthlyEnabled} from '../../lib/evolution/monthly-evolution';
import {evolutionShareEnabled} from '../../lib/evolution/share-card';
import {skillproofLinksEnabled} from '../../lib/evolution/skillproof/proofs';
import {shareableAchievements,publicAchievementUrl,linkedInAchievementUrl} from '../../lib/shareable-achievements';
import {localeContext,serverTranslator} from '../../lib/localization/server';
import AchievementShareActions from '../components/achievement-share-actions';
import styles from './logros-compartibles.module.css';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Logros compartibles | Garciloga',robots:{index:false,follow:false}};
const strings={
 es:{eyebrow:'GARCILOGA · TU RECONOCIMIENTO',title:'Logros compartibles',intro:'Convierte tus avances comprobables en una historia profesional que tú decides cuándo compartir.',verified:'Competencias demostradas',certificates:'Certificados emitidos',public:'Certificados con enlace público',skillTitle:'Mis habilidades demostradas',skillIntro:'El nivel requiere al menos tres evidencias independientes. Para publicar una selección de habilidades utiliza tu portafolio con consentimiento.',level:'Nivel',proof:'Evidencias',noSkills:'Aún no hay habilidades demostradas con evidencia suficiente.',skillsUnavailable:'Las competencias no están disponibles en este momento.',certificateTitle:'Mis certificados',certificateIntro:'Los certificados solo son públicos cuando autorizas expresamente un enlace verificable.',date:'Emitido',published:'Enlace público activo',private:'Solo privado',manage:'Administrar publicación',noCerts:'Todavía no hay certificados emitidos.',noCertData:'No pudimos consultar los certificados. No los mostramos como cero.',copy:'Copiar enlace',copied:'Copiado',more:'Elige qué compartir',portfolio:'Portafolio personal',portfolioHint:'Selecciona proyectos, competencias y certificados que quieras publicar, con consentimiento explícito y opción de despublicar.',evolution:'Evolución mensual',evolutionHint:'Comparte un resumen de progreso, sin evidencias privadas, mediante un enlace que caduca y puedes revocar.',skillproof:'SkillProof verificable',skillproofHint:'Solicita revisión independiente y crea enlaces verificables de competencias aprobadas.',open:'Abrir módulo',notice:'Las habilidades demostradas, los certificados emitidos y las validaciones de SkillProof no son equivalentes. No se publican automáticamente, no predicen ascensos ni certifican desempeño laboral.',home:'Volver a Inicio'},
 en:{eyebrow:'GARCILOGA · YOUR RECOGNITION',title:'Shareable achievements',intro:'Turn verifiable learning milestones into a professional story that you decide when to share.',verified:'Demonstrated skills',certificates:'Issued certificates',public:'Certificates with a public link',skillTitle:'My demonstrated skills',skillIntro:'At least three independent evidence items are required. Publish a selection of skills through your consent-based portfolio.',level:'Level',proof:'Evidence',noSkills:'No skills have enough reviewed evidence yet.',skillsUnavailable:'Skills are temporarily unavailable.',certificateTitle:'My certificates',certificateIntro:'Certificates become public only when you explicitly authorize a verification link.',date:'Issued',published:'Public link active',private:'Private only',manage:'Manage publication',noCerts:'No certificates have been issued yet.',noCertData:'Certificates could not be loaded. Missing data is not shown as zero.',copy:'Copy link',copied:'Copied',more:'Choose what to share',portfolio:'Personal portfolio',portfolioHint:'Select projects, skills and certificates to publish, with explicit consent and an option to unpublish.',evolution:'Monthly evolution',evolutionHint:'Share a summary without private evidence using an expiring, revocable link.',skillproof:'Verifiable SkillProof',skillproofHint:'Request independent review and create verifiable links for approved skills.',open:'Open module',notice:'Demonstrated skills, issued certificates and SkillProof validations are different. Nothing is published automatically; none predicts promotion or certifies job performance.',home:'Back to Home'},
 pt:{eyebrow:'GARCILOGA · SEU RECONHECIMENTO',title:'Conquistas compartilháveis',intro:'Transforme seu progresso comprovado em uma história profissional que você decide quando compartilhar.',verified:'Competências demonstradas',certificates:'Certificados emitidos',public:'Certificados com link público',skillTitle:'Minhas competências demonstradas',skillIntro:'São necessárias pelo menos três evidências independentes. Publique uma seleção usando o portfólio e seu consentimento.',level:'Nível',proof:'Evidências',noSkills:'Ainda não há competências com evidências suficientes.',skillsUnavailable:'As competências estão indisponíveis.',certificateTitle:'Meus certificados',certificateIntro:'Certificados só se tornam públicos quando você autoriza um link verificável.',date:'Emitido',published:'Link público ativo',private:'Somente privado',manage:'Gerenciar publicação',noCerts:'Ainda não há certificados emitidos.',noCertData:'Não foi possível consultar os certificados; dados ausentes não viram zero.',copy:'Copiar link',copied:'Copiado',more:'Escolha o que compartilhar',portfolio:'Portfólio pessoal',portfolioHint:'Selecione projetos, competências e certificados para publicar com consentimento e opção de retirar.',evolution:'Evolução mensal',evolutionHint:'Compartilhe um resumo sem evidências privadas, por um link com validade e revogação.',skillproof:'SkillProof verificável',skillproofHint:'Solicite avaliação independente e crie links verificáveis das competências aprovadas.',open:'Abrir módulo',notice:'Competências demonstradas, certificados e SkillProof são diferentes. Nada é publicado automaticamente e não são previsões de promoção ou avaliações de desempenho.',home:'Voltar ao Início'},
 fr:{eyebrow:'GARCILOGA · VOTRE RECONNAISSANCE',title:'Réalisations à partager',intro:'Transformez vos progrès vérifiables en un récit professionnel que vous choisissez de partager.',verified:'Compétences démontrées',certificates:'Certificats délivrés',public:'Certificats avec lien public',skillTitle:'Mes compétences démontrées',skillIntro:'Trois preuves indépendantes au minimum sont requises. Publiez votre sélection via votre portfolio et votre consentement.',level:'Niveau',proof:'Preuves',noSkills:'Aucune compétence ne dispose encore de preuves suffisantes.',skillsUnavailable:'Les compétences sont indisponibles.',certificateTitle:'Mes certificats',certificateIntro:'Les certificats ne sont publics que si vous autorisez un lien de vérification.',date:'Délivré',published:'Lien public actif',private:'Privé uniquement',manage:'Gérer la publication',noCerts:'Aucun certificat délivré pour le moment.',noCertData:'Impossible de consulter les certificats. Les données manquantes ne deviennent pas zéro.',copy:'Copier le lien',copied:'Copié',more:'Choisir les éléments à partager',portfolio:'Portfolio personnel',portfolioHint:'Sélectionnez projets, compétences et certificats à publier avec consentement explicite et possibilité de retirer.',evolution:'Évolution mensuelle',evolutionHint:'Partagez un résumé sans preuves privées via un lien temporaire et révocable.',skillproof:'SkillProof vérifiable',skillproofHint:'Demandez une revue indépendante et créez des liens vérifiables pour les compétences approuvées.',open:'Ouvrir le module',notice:'Les compétences démontrées, certificats et validations SkillProof sont distincts. Rien n’est publié automatiquement et ces données ne prédisent pas une promotion ni une performance professionnelle.',home:'Retour à l’accueil'}
} as const;
export default async function ShareableAchievementsPage(){
 const account=await accountNavigation();if(!account)redirect('/login');
 if(account.profile?.status!=='active')redirect('/profile');
 const {locale}=await localeContext(),t=strings[locale]??strings.es,translate=await serverTranslator();
 const org=account.organization?.organization_id??null;
 const supabase=await createServerSupabase();
 const [certs,pubs,person]=await Promise.all([
  supabase.from('certificates').select('id,title,issued_at').eq('user_id',account.user.id).order('issued_at',{ascending:false}).limit(500),
  supabase.from('certificate_publications').select('certificate_id,public_id,status').eq('user_id',account.user.id).limit(500),
  roleTrainingEnabled()?trainingPerson(account.user.id,org).catch(()=>null):Promise.resolve(null)
 ]);
 const skillUnavailable=!roleTrainingEnabled()||!person;
 const skills=person?.summary.competencies.map(c=>({key:c.key,name:c.name,level:c.level,count:c.count}))??[];
 const report=shareableAchievements(skills,certs.error?null:certs.data??null,pubs.error?null:pubs.data??null);
 const cards=[
  {href:'/portfolio',name:t.portfolio,hint:t.portfolioHint,icon:'◆'},
  ...(evolutionMonthlyEnabled()&&evolutionShareEnabled()?[{href:'/mi-evolucion',name:t.evolution,hint:t.evolutionHint,icon:'↗'}]:[]),
  ...(org&&skillproofLinksEnabled()?[{href:'/skillproof',name:t.skillproof,hint:t.skillproofHint,icon:'✦'}]:[])
 ];
 const date=(value:string)=>new Intl.DateTimeFormat({es:'es-MX',en:'en-US',pt:'pt-BR',fr:'fr-FR'}[locale],{dateStyle:'medium'}).format(new Date(value));
 return <main className={'wrap '+styles.root}>
  <header className={styles.hero}><p className={styles.eyebrow}>{t.eyebrow}</p><h1>{t.title}</h1><p>{t.intro}</p><Link prefetch={false} href="/inicio?vista=alumno" className={styles.back}>{t.home} →</Link></header>
  <section className={styles.metrics} aria-label={t.title}>
   <div><strong>{skillUnavailable?'—':report.skills.length}</strong><small>{t.verified}</small></div>
   <div><strong>{report.status==='unavailable'?'—':report.certificates.length}</strong><small>{t.certificates}</small></div>
   <div><strong>{report.status==='unavailable'?'—':report.publicCertificates}</strong><small>{t.public}</small></div>
  </section>
  <section className={styles.panel}>
   <div className={styles.panelTitle}><h2>{t.skillTitle}</h2><p>{t.skillIntro}</p></div>
   {skillUnavailable||report.status==='unavailable'?<p role="status">{t.skillsUnavailable}</p>:report.skills.length?<ul className={styles.skills}>{report.skills.map(c=><li key={c.key}><span className={styles.skillIcon} aria-hidden="true">✦</span><div><strong>{translate(c.name)}</strong><small>{t.proof}: {c.count}</small></div><span className={styles.level}>{t.level} {c.level}/4</span></li>)}</ul>:<p className={styles.empty}>{t.noSkills}</p>}
   <Link prefetch={false} className={styles.textLink} href="/portfolio">{t.manage} →</Link>
  </section>
  <section className={styles.panel}>
   <div className={styles.panelTitle}><h2>{t.certificateTitle}</h2><p>{t.certificateIntro}</p></div>
   {report.status==='unavailable'?<p role="status">{t.noCertData}</p>:report.certificates.length?<div className={styles.certs}>
    {report.certificates.map(cert=>{const url=publicAchievementUrl(cert.publicPath),linkedin=linkedInAchievementUrl(cert.publicPath);
     return <article className={styles.certificate} key={cert.id}>
      <div className={styles.certHead}><span className={styles.ribbon} aria-hidden="true">✧</span><span className={styles.state} data-public={Boolean(url)}>{url?t.published:t.private}</span></div>
      <h3>{cert.title}</h3><p>{t.date}: {date(cert.issuedAt)}</p>
      {url&&linkedin?<AchievementShareActions url={url} linkedin={linkedin} copyLabel={t.copy} copiedLabel={t.copied}/>:<Link prefetch={false} href="/certificates" className={styles.manage}>{t.manage} →</Link>}
     </article>;
    })}
   </div>:<p className={styles.empty}>{t.noCerts}</p>}
  </section>
  <section className={styles.panel}><div className={styles.panelTitle}><h2>{t.more}</h2></div><div className={styles.destinations}>{cards.map(card=><Link key={card.href} href={card.href} prefetch={false}><span className={styles.icon}>{card.icon}</span><strong>{card.name}</strong><small>{card.hint}</small><b>{t.open} →</b></Link>)}</div></section>
  <p className={styles.notice}>{t.notice}</p>
 </main>;
}
