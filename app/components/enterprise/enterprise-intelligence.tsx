'use client';
import Link from 'next/link';
import type {OrganizationCommand} from '../../../lib/organization-command';
import {enterpriseIntelligence,type EnterpriseSignal} from '../../../lib/enterprise-intelligence';
import {useLanguage} from '../localization/provider';
import styles from './enterprise-intelligence.module.css';

const messages={
 es:{
  eyebrow:'GARCILOGA / INTELIGENCIA EMPRESARIAL',heading:'Oportunidades de desarrollo del equipo',
  subtitle:'Detecta fortalezas con evidencia, identifica brechas frente a competencias esperadas y decide dónde acompañar mejor a cada persona.',
  tag:'Análisis explicable',unavailable:'Las evidencias o los perfiles de competencias están temporalmente no disponibles. No calculamos conclusiones parciales.',
  people:'Personas autorizadas',assessed:'Con competencias medidas',missing:'Sin evidencia suficiente',
  strengths:'Fortalezas para explorar',strengthsDesc:'Competencias demostradas con al menos tres evidencias. Pueden orientar conversaciones y nuevas experiencias.',
  strengthsEmpty:'Todavía no hay fortalezas con evidencia suficiente para mostrar.',strengthsLimited:'personas con fortalezas observadas.',
  gaps:'Brechas para acompañar',gapsDesc:'Diferencias medidas frente al nivel esperado del perfil formativo, no evaluaciones de desempeño.',
  gapsEmpty:'No hay brechas verificables frente a un perfil formativo. Puede faltar un nivel esperado definido.',
  gapsLimited:'oportunidades medidas.',level:'nivel',expected:'esperado',evidence:'evidencias',of:'de',showing:'Mostrando',
  strengthNote:'No certifica idoneidad para otro puesto',gapNote:'Siguiente paso: práctica guiada y reevaluación',
  evaluate:'Planificar evaluación:',personSingular:'persona',personPlural:'personas',without:'sin suficientes evidencias',
  evaluateDesc:'No indica desempeño bajo: simplemente aún no existe una medición suficiente.',
  rest:'Se muestran 12 de',seePeople:'Consulta Personas para revisar el resto.',
  footnote:'Se muestran únicamente colaboradores dentro de tu alcance autorizado. No hay clasificación automática de empleados, predicción de ascensos ni decisiones de personal. Toda acción requiere revisión humana.',
 },
 en:{
  eyebrow:'GARCILOGA / BUSINESS INTELLIGENCE',heading:'Team development opportunities',
  subtitle:'Discover evidence-backed strengths, identify gaps against expected skills, and decide where additional support can help.',
  tag:'Explainable insights',unavailable:'Assessment evidence or skill profiles are temporarily unavailable. We do not make conclusions from incomplete data.',
  people:'Authorized people',assessed:'With assessed skills',missing:'Insufficient evidence',
  strengths:'Strengths worth exploring',strengthsDesc:'Skills supported by at least three assessments. Use them to guide conversations and development opportunities.',
  strengthsEmpty:'No strengths have sufficient evidence to display yet.',strengthsLimited:'people with observed strengths.',
  gaps:'Development gaps',gapsDesc:'Measured differences versus the learning profile expectations, not performance evaluations.',
  gapsEmpty:'No verifiable gaps against an assigned learning profile. An expected level may be missing.',
  gapsLimited:'measured opportunities.',level:'level',expected:'expected',evidence:'assessments',of:'of',showing:'Showing',
  strengthNote:'Does not certify suitability for another role',gapNote:'Next step: supported practice and reassessment',
  evaluate:'Plan an assessment:',personSingular:'person',personPlural:'people',without:'without enough evidence',
  evaluateDesc:'This does not imply poor performance; there is simply not enough assessment data yet.',
  rest:'Showing 12 of',seePeople:'Open People to review the rest.',
  footnote:'Only team members within your authorized scope are shown. There is no automatic employee ranking, promotion prediction, or staffing decision. All actions require human review.',
 },
 pt:{
  eyebrow:'GARCILOGA / INTELIGÊNCIA EMPRESARIAL',heading:'Oportunidades de desenvolvimento da equipe',
  subtitle:'Identifique pontos fortes com evidências, lacunas em relação às competências esperadas e onde oferecer mais apoio.',
  tag:'Análise explicável',unavailable:'As evidências ou os perfis de competências estão temporariamente indisponíveis. Não tiramos conclusões com dados incompletos.',
  people:'Pessoas autorizadas',assessed:'Com competências avaliadas',missing:'Evidências insuficientes',
  strengths:'Pontos fortes a explorar',strengthsDesc:'Competências demonstradas por pelo menos três evidências. Use-as para orientar conversas e oportunidades.',
  strengthsEmpty:'Ainda não há pontos fortes com evidências suficientes.',strengthsLimited:'pessoas com pontos fortes observados.',
  gaps:'Lacunas para desenvolver',gapsDesc:'Diferenças medidas em relação ao nível esperado do perfil de aprendizagem, não avaliações de desempenho.',
  gapsEmpty:'Não há lacunas verificáveis frente a um perfil de aprendizagem. Pode faltar um nível esperado.',
  gapsLimited:'oportunidades medidas.',level:'nível',expected:'esperado',evidence:'evidências',of:'de',showing:'Exibindo',
  strengthNote:'Não comprova aptidão para outro cargo',gapNote:'Próximo passo: prática orientada e reavaliação',
  evaluate:'Planejar avaliação:',personSingular:'pessoa',personPlural:'pessoas',without:'sem evidências suficientes',
  evaluateDesc:'Isso não indica baixo desempenho; ainda não existem dados suficientes.',
  rest:'Exibindo 12 de',seePeople:'Acesse Pessoas para ver as demais.',
  footnote:'Somente colaboradores dentro do seu acesso autorizado são exibidos. Não há classificação automática, previsão de promoção nem decisões de pessoal. Toda ação exige revisão humana.',
 },
 fr:{
  eyebrow:'GARCILOGA / INTELLIGENCE D’ENTREPRISE',heading:'Possibilités de développement de l’équipe',
  subtitle:'Repérez les points forts étayés par des preuves, les écarts de compétences et les besoins d’accompagnement.',
  tag:'Analyse explicable',unavailable:'Les évaluations ou les profils de compétences sont momentanément indisponibles. Aucune conclusion ne repose sur des données incomplètes.',
  people:'Personnes autorisées',assessed:'Avec compétences évaluées',missing:'Preuves insuffisantes',
  strengths:'Points forts à explorer',strengthsDesc:'Compétences étayées par au moins trois évaluations. Elles peuvent guider les échanges et le développement.',
  strengthsEmpty:'Aucun point fort ne dispose encore de preuves suffisantes.',strengthsLimited:'personnes présentant des points forts observés.',
  gaps:'Écarts à accompagner',gapsDesc:'Différences mesurées par rapport au niveau attendu du parcours de formation, et non évaluations de performance.',
  gapsEmpty:'Aucun écart vérifiable par rapport à un profil de formation. Un niveau attendu peut manquer.',
  gapsLimited:'possibilités mesurées.',level:'niveau',expected:'attendu',evidence:'évaluations',of:'sur',showing:'Affichage de',
  strengthNote:'Ne certifie pas l’aptitude à un autre poste',gapNote:'Prochaine étape : pratique accompagnée et réévaluation',
  evaluate:'Planifier une évaluation :',personSingular:'personne',personPlural:'personnes',without:'sans preuves suffisantes',
  evaluateDesc:'Cela ne signifie pas une faible performance : les données restent insuffisantes.',
  rest:'Affichage de 12 sur',seePeople:'Consultez Personnes pour voir le reste.',
  footnote:'Seuls les collaborateurs relevant de votre périmètre autorisé sont affichés. Aucun classement automatique, aucune prédiction de promotion ni décision RH. Chaque action exige une validation humaine.',
 },
} as const;

function Person({signal}:{signal:EnterpriseSignal}){
 return signal.href?
  <Link prefetch={false} href={signal.href} className={styles.person}><span translate="no">{signal.personName}</span></Link>:
  <span className={styles.person} translate="no">{signal.personName}</span>;
}

/** Advisory-only observations with explicit provenance and human oversight. */
export default function EnterpriseIntelligence({data}:{data:OrganizationCommand}){
 const {locale}=useLanguage();
 const t=messages[locale]??messages.es;
 const analysis=enterpriseIntelligence(data);
 if(analysis.status==='forbidden')return null;
 return <section className={styles.root} aria-labelledby="enterprise-intelligence-title">
  <header className={styles.header}>
   <div><span className={styles.eyebrow}>{t.eyebrow}</span><h3 className={styles.heading} id="enterprise-intelligence-title">{t.heading}</h3><p className={styles.subtitle}>{t.subtitle}</p></div>
   <span className={styles.tag}>{t.tag}</span>
  </header>
  {analysis.status==='unavailable'?<p role="status" className={styles.empty}>{t.unavailable}</p>:<>
   <div className={styles.stats} aria-label={t.heading}>
    <div className={styles.metric}><strong>{analysis.people}</strong><span>{t.people}</span></div>
    <div className={styles.metric}><strong>{analysis.assessed}</strong><span>{t.assessed}</span></div>
    <div className={styles.metric}><strong>{analysis.needEvidence}</strong><span>{t.missing}</span></div>
   </div>
   <div className={styles.columns}>
    <article className={styles.column}>
     <h4>{t.strengths}</h4><p className={styles.desc}>{t.strengthsDesc}</p>
     {analysis.strengths.length?<ul className={styles.list}>{analysis.strengths.slice(0,6).map(s=><li key={s.personId}>
      <Person signal={s}/><span className={styles.detail}>{s.competency} · {t.level} {s.level}/4</span>
      <span className={styles.note}>{s.evidenceCount} {t.evidence} · {t.strengthNote}</span>
     </li>)}</ul>:<p className={styles.empty}>{t.strengthsEmpty}</p>}
     {analysis.strengths.length>6&&<p className={styles.note}>{t.showing} 6 {t.of} {analysis.strengths.length} {t.strengthsLimited}</p>}
    </article>
    <article className={styles.column}>
     <h4>{t.gaps}</h4><p className={styles.desc}>{t.gapsDesc}</p>
     {analysis.development.length?<ul className={styles.list}>{analysis.development.slice(0,6).map(s=><li key={s.personId}>
      <Person signal={s}/><span className={styles.detail}>{s.competency} · {t.level} {s.level}/4, {t.expected} {s.expected}/4</span>
      <span className={styles.note}>{s.evidenceCount} {t.evidence} · {t.gapNote}</span>
     </li>)}</ul>:<p className={styles.empty}>{t.gapsEmpty}</p>}
     {analysis.development.length>6&&<p className={styles.note}>{t.showing} 6 {t.of} {analysis.development.length} {t.gapsLimited}</p>}
    </article>
   </div>
   {analysis.withoutEvidence.length>0&&<details className={styles.unknown}>
    <summary>{t.evaluate} {analysis.needEvidence} {analysis.needEvidence===1?t.personSingular:t.personPlural} {t.without}</summary>
    <p className={styles.desc}>{t.evaluateDesc}</p><ul>{analysis.withoutEvidence.slice(0,12).map(p=><li key={p.id}>{p.href?<Link prefetch={false} href={p.href}><span translate="no">{p.name}</span></Link>:<span translate="no">{p.name}</span>}</li>)}</ul>
    {analysis.withoutEvidence.length>12&&<p className={styles.note}>{t.rest} {analysis.withoutEvidence.length}. {t.seePeople}</p>}
   </details>}
   <p className={styles.evidence}>{t.footnote}</p>
  </>}
 </section>;
}
