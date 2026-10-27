import type {ReactNode} from 'react';
import type {DeliverySnapshot, GoalSnapshot, PracticeSnapshot, StageSnapshot, JourneySummary} from './contracts';
import {verifiedStageProgress} from './contracts';
import type {ExperienceCopy} from './copy';
import styles from './experience.module.css';

function Panel({title, children}: {title: string; children: ReactNode}) {
  return <article className={styles.panel}><h3>{title}</h3>{children}</article>;
}
export function StageProgressWidget({stage, copy: t}: {stage?: StageSnapshot | null; copy: ExperienceCopy}) {
  const progress = verifiedStageProgress(stage);
  return <Panel title={t.stageProgress}>
    <p className={styles.primaryValue}>{stage?.title || t.stageUnknown}</p>
    {progress ? <>
      <progress className={styles.progress} value={progress.completed} max={progress.total} aria-label={t.stageProgress}/>
      <p className={styles.supporting}>{progress.completed}/{progress.total} · {progress.percent}%</p>
    </> : <p className={styles.supporting}>{t.stageNoProgress}</p>}
  </Panel>;
}
export function PendingDecisionsWidget({summary, copy: t}: {summary: JourneySummary; copy: ExperienceCopy}) {
  return <Panel title={t.nextDecision}><p className={styles.primaryValue}>{summary.finished ? t.finished : summary.currentTitle ?? t.unknown}</p>
    <p className={styles.supporting}>{t.choices}: <strong>{summary.availableChoices}</strong></p></Panel>;
}
export function TrajectoryWidget({summary, copy: t}: {summary: JourneySummary; copy: ExperienceCopy}) {
  return <Panel title={t.trajectory}><p className={styles.number}>{summary.recordedDecisions}</p>
    <p className={styles.supporting}>{t.decisions} · {summary.finished ? t.finished : t.active}</p></Panel>;
}
export function PracticeWidget({practice, copy: t}: {practice?: PracticeSnapshot | null; copy: ExperienceCopy}) {
  return <Panel title={t.next}>{practice ? <>
    <p className={styles.primaryValue}>{practice.title}</p>
    <p><strong>{t.objective}:</strong> {practice.objective}</p>
    <p><strong>{t.criterion}:</strong> {practice.criterion}</p>
  </> : <p className={styles.supporting}>{t.nextUnknown}</p>}</Panel>;
}
export function HumanReviewWidget({delivery, copy: t}: {delivery?: DeliverySnapshot | null; copy: ExperienceCopy}) {
  const status = delivery?.kind === 'not_submitted' ? t.notSubmitted
    : delivery?.kind === 'pending_review' ? t.reviewPending
    : delivery?.kind === 'reviewed' ? t.reviewed : t.deliveryUnknown;
  return <Panel title={t.delivery}><p className={styles.primaryValue}>{status}</p>
    <p className={styles.supporting}>{t.noCertification}</p></Panel>;
}
export function LearningGoalsWidget({goals, copy: t}: {goals?: readonly GoalSnapshot[] | null; copy: ExperienceCopy}) {
  const status = {unknown:t.goalUnknown,pending:t.goalPending,in_progress:t.goalStarted,completed:t.goalCompleted};
  return <Panel title={t.goals}>{goals?.length ? <ul className={styles.goals}>
    {goals.map(goal=><li key={goal.id}><span>{goal.title}</span><small>{status[goal.status]}</small></li>)}
  </ul> : <p className={styles.supporting}>{t.goalsEmpty}</p>}</Panel>;
}
