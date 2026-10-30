/**
 * Prisma Evolution · Frente 2 — narrative season contract.
 *
 * A season chapter is authored once and compiled per participant into a plain
 * engine `Scenario` (lib/detroid/engine.ts, Frente 1). The engine is consumed,
 * never modified: conditional nodes, role variants and carried world state are
 * resolved BEFORE the engine sees the scenario, so replay stays deterministic
 * as long as the compiled scenario (id + version) is stored with the attempt.
 *
 * All organisations and people are fictional. Metrics describe the fictional
 * case, never the ability of the participant.
 */
import type {Metrics} from '../../detroid/engine.ts';

export type NarrativeRole = 'employee'|'team_leader'|'admin';
export type ExperienceBand = 'new'|'practiced'|'senior';
export type Locale = 'es-MX'|'en';
export type EditorialStatus = 'draft'|'in_review'|'approved'|'published'|'retired';

/** es-MX is authoritative; other locales are optional and fall back with a report. */
export type LocalizedText = Readonly<{'es-MX': string} & Partial<Record<Exclude<Locale,'es-MX'>, string>>>;

export type Condition = Readonly<{
  roles?: readonly NarrativeRole[];
  experience?: readonly ExperienceBand[];
  flag?: string;
  notFlag?: string;
  /** A future hook planted by an earlier season is pending in the world. */
  hook?: string;
  relationAtLeast?: Readonly<{who: string; value: number}>;
  relationBelow?: Readonly<{who: string; value: number}>;
  all?: readonly Condition[];
  any?: readonly Condition[];
}>;

export type FutureHook = Readonly<{
  id: string;
  /** Month (1–12) of the editorial catalog where the hook may surface. */
  month: number;
  summary: LocalizedText;
}>;

/** Persistent consequences derived from a choice; applied after the chapter ends. */
export type Carry = Readonly<{
  flags?: readonly string[];
  clearFlags?: readonly string[];
  relations?: Readonly<Record<string, number>>;
  orgs?: Readonly<Record<string, Readonly<Record<string, number>>>>;
  hooks?: readonly FutureHook[];
  /** Hooks this consequence settles; they stop being pending. */
  resolveHooks?: readonly string[];
  /** Marks the decision as a recoverable mistake worth reflecting on. */
  lesson?: LocalizedText;
}>;

export type AuthoredChoice = Readonly<{
  id: string;
  label: LocalizedText;
  next: string;
  /** First matching rule overrides `next`. */
  nextWhen?: readonly Readonly<{when: Condition; next: string}>[];
  delta: Metrics;
  later?: readonly Readonly<{at: string; delta: Metrics}>[];
  minimumMetrics?: Metrics;
  when?: Condition;
  carry?: Carry;
  /** Domain tags let analytics connect commercial, finance, ops, ethics, leadership and service. */
  domains: readonly Domain[];
}>;

export type Domain = 'commercial'|'finance'|'operations'|'ethics'|'leadership'|'customer';

export type AuthoredNode = Readonly<{
  id: string;
  title: LocalizedText;
  /** Information deliberately missing at this point; shown to authors and in reflections. */
  unknowns?: readonly string[];
  terminal?: boolean;
  /** `recovery` nodes exist to turn a mistake into a learning path, not a penalty. */
  kind?: 'decision'|'event'|'recovery'|'close';
  when?: Condition;
  choices: readonly AuthoredChoice[];
}>;

export type OutcomeRule = Readonly<{metric: string; atLeast?: number; below?: number; carry: Carry}>;

export type AuthoredChapter = Readonly<{
  key: string;
  seasonId: string;
  order: number;
  contentVersion: number;
  status: EditorialStatus;
  title: LocalizedText;
  competencies: readonly string[];
  initial: Metrics;
  initialWhen?: readonly Readonly<{when: Condition; delta: Metrics}>[];
  /** Start node per role; falls back to `start`. */
  start: string;
  startByRole?: Readonly<Partial<Record<NarrativeRole, string>>>;
  nodes: readonly AuthoredNode[];
  outcomes?: readonly OutcomeRule[];
}>;

export type Persona = Readonly<{id: string; name: string; org: string; role: LocalizedText; baseline: number}>;
export type Organisation = Readonly<{id: string; name: string; kind: 'client'|'employer'|'partner'|'competitor'; baseline: Readonly<Record<string, number>>}>;

export type WorldState = Readonly<{
  flags: readonly string[];
  relations: Readonly<Record<string, number>>;
  orgs: Readonly<Record<string, Readonly<Record<string, number>>>>;
  hooks: readonly FutureHook[];
  lessons: readonly Readonly<{chapter: string; choice: string; text: LocalizedText}>[];
  completed: readonly string[];
}>;

export type ParticipantContext = Readonly<{
  role: NarrativeRole;
  experience: ExperienceBand;
  world: WorldState;
}>;
