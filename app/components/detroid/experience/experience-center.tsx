import {useId} from 'react';
import type {Locale} from '../../../../lib/localization/shared';
import type {ExperienceView} from './contracts';
import {summarizeJourney} from './contracts';
import {copyForExperience} from './copy';
import {
  HumanReviewWidget, LearningGoalsWidget, PendingDecisionsWidget,
  PracticeWidget, StageProgressWidget, TrajectoryWidget,
} from './professional-widgets';
import styles from './experience.module.css';

/** Presentational only. No fetch, authentication, theme scheduler, local storage or
 * privileged action. The integrator owns authorized reads and error invalidation. */
export default function DetroidExperienceCenter({view, locale}: {view: ExperienceView; locale: Locale}) {
  const t = copyForExperience(locale);
  const titleId = useId();
  const message = view.kind === 'loading' ? t.wait : view.kind === 'denied' ? t.denied
    : view.kind === 'error' ? t.error : t.empty;
  return <section className={styles.root} lang={locale} aria-labelledby={titleId} aria-busy={view.kind === 'loading'}>
    <header className={styles.header}><div><p className={styles.eyebrow}>GARCILOGA · DETROID</p>
      <h2 id={titleId}>{t.title}</h2><p>{t.subtitle}</p></div>
      <p className={styles.brandDescription}>Workforce Development &amp; Skills Intelligence Suite</p>
    </header>
    {view.kind !== 'ready' ? <p className={styles.empty} role={view.kind === 'error' || view.kind === 'denied' ? 'alert' : 'status'}>{message}</p> : <>
      <div className={styles.identity}>
        <div><span>{t.simulated}</span><strong>{view.journey.company}</strong></div>
        <div><span>{t.scenario}</span><strong>{view.journey.scenario}</strong></div>
        <div><span>{t.stage}</span><strong>{view.stage?.title || t.stageUnknown}</strong></div>
      </div>
      <p className={styles.provenance}>{t.source} · {view.journey.finished ? t.finished : t.active}</p>
      <div className={styles.widgets}>
        <TrajectoryWidget summary={summarizeJourney(view.journey)} copy={t}/>
        <PendingDecisionsWidget summary={summarizeJourney(view.journey)} copy={t}/>
        <StageProgressWidget stage={view.stage} copy={t}/>
        <HumanReviewWidget delivery={view.delivery} copy={t}/>
        <PracticeWidget practice={view.nextPractice} copy={t}/>
        <LearningGoalsWidget goals={view.goals} copy={t}/>
      </div>
      <p className={styles.disclaimer}>{t.noCertification}</p>
    </>}
  </section>;
}
