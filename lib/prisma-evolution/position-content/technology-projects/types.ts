/**
 * Frente 3 · Tecnología y proyectos — authoring contract for the 30 extended
 * chapters (orders 7–36) that follow the six PR #432 stages of each position.
 * Specs are plain data; `builder.ts` turns them into engine-compatible
 * AuthoredChapter objects. Everything is fictional and DRAFT.
 */
import type {Metrics} from '../../../detroid/engine.ts';
import type {Domain} from '../../narrative/types.ts';

export type ThreadId = 'O'|'A'|'B'|'C'|'D'|'E'|'F';

/** A causal thread: a professional shortcut whose consequences surface months later. */
export type ThreadSpec = Readonly<{name: string; dividend: string}>;

export type ChapterSpec = Readonly<{
  /** Short title. */ t: string;
  /** Situation shown at the opening decision. */ s: string;
  /** Complication revealed after the opening decision. */ c: string;
  /** Role-specific actions: [rigor, expedite (plants the thread), negotiate]. */
  a: readonly [string, string, string];
  /** Information deliberately missing at the opening decision. */
  u: readonly [string, string];
  /** Delayed consequence text (required exactly when the schedule echoes a thread). */
  e?: string;
  /** Level ≥4: two contradictory diagnoses and the index of the one that the evidence supports. */
  k?: readonly [string, string, 0|1];
  /** Level ≥5: simultaneous incident competing for the same limited capacity. */
  p?: string;
  /** Planted thread / echoed thread overrides; default comes from F3_SCHEDULE. null = none. */
  pl?: ThreadId|null; ec?: ThreadId|null;
  /** Level 6: three defensible strategies [conservative, balanced, bold]. */
  g?: readonly [string, string, string];
}>;

export type PositionProfile = Readonly<{
  /** Primary fictional indicator (same key as the PR #432 stage metric). */
  metric: string;
  /** Secondary, role-specific fictional indicator. */
  secondary: string;
  domain: Domain;
  rigor: Metrics; expedite: Metrics; negotiate: Metrics;
  /** Labels for the complication node: [validate, bound, trace-dependency]. */
  signal: readonly [string, string, string];
  /** Label of the discriminating test used when diagnoses contradict. */
  discriminate: string;
  /** Labels for simultaneous incidents: [triage, split, borrow-capacity]. */
  parallel: readonly [string, string, string];
  threads: Readonly<Record<Exclude<ThreadId,'O'>, ThreadSpec>>;
  /** Exactly 30 specs, orders 7..36. */
  chapters: readonly ChapterSpec[];
}>;
