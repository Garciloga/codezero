import 'server-only';
import type {Locale} from '../../../../lib/localization/shared';
import type {ExperienceCandidates, RenderLease} from './integration-gates';
import {gateExperienceViews} from './integration-gates';
import {redactCompetencyView} from './competency-public';
import {publicExperienceView} from './public-experience';
import {publicEnterpriseView} from './enterprise-public';
import {publicMetricNames} from './metric-names-public';
import {observedMetricRows} from './decision-inspector-model';
import {publicComparisonView} from './public-comparison';
import DetroidExperienceCenter from './experience-center';
import DetroidDecisionTree from './decision-tree';
import SavedAttemptComparison from './saved-attempt-comparison';
import DetroidCompetencyPanel from './competency-panel';
import DetroidEnterpriseDashboard from './enterprise-dashboard';
import styles from './experience-surface.module.css';

type SurfaceProps = {
  /** SERVER-VERIFIED lease: do not construct from request JSON. */
  lease: RenderLease;
  /** Read results resolved for this SAME authorized subject and scope. */
  views: ExperienceCandidates;
  locale: Locale;
  metricNames?: Readonly<Record<string, string>>;
};

const statusCopy = {
  es: {loading: 'Comprobando acceso a la experiencia…', denied: 'Acceso no disponible para este contexto.'},
  en: {loading: 'Checking access to the experience…', denied: 'Access is unavailable in this context.'},
  pt: {loading: 'Verificando acesso à experiência…', denied: 'Acesso indisponível neste contexto.'},
  fr: {loading: "Vérification de l’accès à l’expérience…", denied: "Accès indisponible dans ce contexte."},
} as const;

/** SERVER composition boundary. This file MUST NOT have 'use client'.
 * Apply the lease before serializing any protected props to client components.
 * Auth, membership, permission checks, RLS and cache invalidation are owned by
 * the calling SERVER data reader; this boundary is defense in depth only.
 */
export default function DetroidExperienceSurface({lease,views,locale,metricNames}:SurfaceProps){
  const safe = gateExperienceViews(lease, views);
  const publicCompetencies = redactCompetencyView(safe.competencies);
  const publicExperience = publicExperienceView(safe.experience);
  const treeNames=publicExperience.kind==='ready'?publicMetricNames(observedMetricRows(publicExperience.journey),metricNames):undefined;
  const publicEnterprise = publicEnterpriseView(safe.enterprise);
  const publicComparison = publicComparisonView(safe.comparison);
  const publicNames = publicComparison.kind==='ready'
    ? publicMetricNames(publicComparison.comparison.metrics,metricNames):undefined;
  if(lease.kind!=='ready'){
    return <section className={styles.status} lang={locale}
      role={lease.kind==='denied'?'alert':'status'} aria-busy={lease.kind==='loading'}>
      <p>{statusCopy[locale][lease.kind]}</p>
    </section>;
  }

  if(lease.scope.kind==='individual'){
    return <div className={styles.root} lang={locale}>
      <DetroidExperienceCenter
        key={lease.scope.attempt ? lease.scope.attempt.id+':'+lease.scope.attempt.revision:'no-attempt'}
        view={publicExperience} locale={locale}/>
      {publicExperience.kind==='ready'&&
        <DetroidDecisionTree key={publicExperience.journey.id+':'+publicExperience.journey.revision}
          journey={publicExperience.journey} locale={locale} stageTitle={publicExperience.stage?.title} metricNames={treeNames}/>}
      {lease.scope.comparisonPair&&publicComparison.kind!=='empty'&&
        <SavedAttemptComparison
          key={lease.scope.comparisonPair ?
            [lease.scope.comparisonPair.left.id,lease.scope.comparisonPair.left.revision,
              lease.scope.comparisonPair.right.id,lease.scope.comparisonPair.right.revision].join(':') : 'no-pair'}
          view={publicComparison} locale={locale} metricNames={publicNames}/>}
      {publicCompetencies.kind!=='empty'&&
        <DetroidCompetencyPanel
          key={publicCompetencies.kind==='ready'
            ? publicCompetencies.snapshot.readAt+':'+(publicCompetencies.snapshot.profileVersion??'none')
            : publicCompetencies.kind}
          view={publicCompetencies} locale={locale}/>}
    </div>;
  }

  return <div className={styles.root} lang={locale}>
    <DetroidEnterpriseDashboard
      key={lease.scope.organizationId+':'+(publicEnterprise.kind==='ready'?publicEnterprise.snapshot.readAt:'not-ready')}
      view={publicEnterprise} locale={locale}/>
    {publicCompetencies.kind!=='empty'&&
      <DetroidCompetencyPanel key={lease.scope.organizationId+':'+
        (publicCompetencies.kind==='ready'?publicCompetencies.snapshot.readAt:publicCompetencies.kind)}
        view={publicCompetencies} locale={locale}/>}
  </div>;
}
