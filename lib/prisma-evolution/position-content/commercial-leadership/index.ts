/**
 * Prisma Evolution 2.0 · Frente 2 — Comercial y Liderazgo (DRAFT, OFF).
 *
 * 5 positions × 30 additional chapters = 150. Combined with the six PR #432
 * stages per position (months 1–2) this yields a 36-chapter, 12-month arc,
 * three chapters per month.
 *
 * Measurement here is strictly about the fictional simulation. No function in
 * this module produces job-performance scores, hiring or promotion advice.
 */
import {positionArc} from '../../position-trees.ts';
import type {AuthoredChapter} from '../../narrative/types.ts';
import type {ReplayedChapter} from '../../narrative/season-runtime.ts';
import {buildBook, firstEcho, monthOf, tierOf, F2_FIRST_ORDER, F2_LAST_ORDER, F2_POSITIONS, type F2Position, type RoleBook} from './builder.ts';
import {ACCOUNT_MANAGER_BOOK} from './account-manager.ts';
import {KEY_ACCOUNT_MANAGER_BOOK} from './key-account-manager.ts';
import {SDR_BDR_BOOK} from './sdr-bdr.ts';
import {ACCOUNT_EXECUTIVE_BOOK} from './account-executive.ts';
import {MANAGER_TEAM_LEAD_BOOK} from './manager-team-lead.ts';
import {F2_CHAPTER_FOLLOWUPS} from './chapter-followups.ts';
import {o} from './builder.ts';

/**
 * Experience-band levers: `new` can ask for structured support, `senior` can
 * take a higher-leverage but riskier move. Neither is the "right" answer.
 */
const EXPERIENCE: Record<F2Position, RoleBook['experienceOptions']> = {
  account_manager: {new: o('new-ask-finance', 'Pedir a Marta que revise contigo el cálculo de margen antes de responder', {e: 3, m: 1, c: -3}), senior: o('senior-reframe', 'Replantear la negociación como un acuerdo de cuenta completo, no de precio', {n: 3, r: 3, c: -2})},
  key_account_manager: {new: o('new-shadow', 'Preparar la respuesta con un KAM con más experiencia', {e: 3, n: 1, c: -3}), senior: o('senior-board', 'Ir directamente al consejo del cliente con una propuesta estratégica', {n: 4, r: 4})},
  sdr_bdr: {new: o('new-script-review', 'Pedir a Jorge que revise tu guion de calificación antes del contacto', {q: 3, e: 2, c: -3}), senior: o('senior-account-plan', 'Diseñar un plan de cuenta multicontacto coordinado con Paula', {n: 3, c: -3, r: 2})},
  account_executive: {new: o('new-deal-desk', 'Llevar el caso a la mesa de deals antes de comprometer términos', {e: 3, r: -2, c: -3}), senior: o('senior-exec-sponsor', 'Abrir una conversación entre directivos para cambiar los términos del acuerdo', {n: 3, r: 3})},
  manager_team_lead: {new: o('new-hr-coaching', 'Pedir a Patricia acompañamiento antes de decidir', {e: 3, t: 1, c: -3}), senior: o('senior-redesign', 'Rediseñar la forma de trabajo del equipo en lugar de resolver el caso aislado', {m: 3, n: -2, r: 2})},
};
const withExtras = (b: RoleBook): RoleBook => ({...b, experienceOptions: EXPERIENCE[b.position], chapterFollowups: F2_CHAPTER_FOLLOWUPS[b.position]});

export {F2_POSITIONS, F2_FIRST_ORDER, F2_LAST_ORDER, monthOf, tierOf};
export type {F2Position, RoleBook};

export const F2_BOOKS: Readonly<Record<F2Position, RoleBook>> = Object.freeze({
  account_manager: withExtras(ACCOUNT_MANAGER_BOOK),
  key_account_manager: withExtras(KEY_ACCOUNT_MANAGER_BOOK),
  sdr_bdr: withExtras(SDR_BDR_BOOK),
  account_executive: withExtras(ACCOUNT_EXECUTIVE_BOOK),
  manager_team_lead: withExtras(MANAGER_TEAM_LEAD_BOOK),
});

/**
 * Editorial audit of the six PR #432 stages: they are kept untouched and mapped
 * to months 1–2 (orders 1–6). Their `<position>_debt_1` flag (the stage-1
 * shortcut) is echoed by chapter 7 of every F2 book, so the arc is continuous.
 */
export const F2_EXISTING_STAGE_MAP = Object.freeze([
  {order: 1, month: 1, role: 'diagnóstico — origen de la cadena principal (debt_1)'},
  {order: 2, month: 1, role: 'tensiones — primera presión del objetivo'},
  {order: 3, month: 1, role: 'dependencias — primera recuperación posible'},
  {order: 4, month: 2, role: 'consecuencias'},
  {order: 5, month: 2, role: 'crisis combinada'},
  {order: 6, month: 2, role: 'integración — puede cerrar debt_1 antes del F2'},
]);

const cache = new Map<F2Position, readonly AuthoredChapter[]>();
function assertPosition(p: string): asserts p is F2Position {
  if (!(F2_POSITIONS as readonly string[]).includes(p)) throw new Error('UNKNOWN_F2_POSITION');
}
/** The 30 new chapters (orders 7–36). Status is always draft. */
export function f2Chapters(position: F2Position): readonly AuthoredChapter[] {
  assertPosition(position);
  if (!cache.has(position)) cache.set(position, buildBook(F2_BOOKS[position]));
  return cache.get(position)!;
}
/** Full 36-chapter trajectory: PR #432 stages 1–6 followed by F2 chapters 7–36. */
export function f2Trajectory(position: F2Position): readonly AuthoredChapter[] {
  return Object.freeze([...positionArc(position), ...f2Chapters(position)]);
}

/** Static causal map for editors/QA: who plants each flag and where it echoes. */
export function f2CausalMap(position: F2Position) {
  const book = F2_BOOKS[position];
  const planted = new Map<string, number[]>(), echoed = new Map<string, number[]>();
  book.chapters.forEach((c, i) => {
    const order = F2_FIRST_ORDER + i;
    for (const opt of c.o) for (const f of opt.plant ?? []) planted.set(f, [...(planted.get(f) ?? []), order]);
    for (const e of c.e ?? []) echoed.set(e.flag, [...(echoed.get(e.flag) ?? []), order]);
  });
  return [...new Set([...planted.keys(), ...echoed.keys()])].sort().map(flag => ({
    flag, plantedAt: planted.get(flag) ?? [], echoedAt: echoed.get(flag) ?? [],
    nextEchoAfterFirstPlant: planted.get(flag) ? firstEcho(book, flag, planted.get(flag)![0]) ?? null : null,
  }));
}

export function f2Manifest() {
  return F2_POSITIONS.map(position => ({
    position, name: F2_BOOKS[position].name, chapters: f2Chapters(position).length,
    orders: [F2_FIRST_ORDER, F2_LAST_ORDER], months: [monthOf(F2_FIRST_ORDER), monthOf(F2_LAST_ORDER)],
    titles: f2Chapters(position).map(c => c.title['es-MX']), status: 'draft' as const,
  }));
}

/**
 * Private simulation projection. Separates completion, experienced complexity,
 * consequences created and recovered. `academicRubric` is never computed here:
 * it can only come from independent human reviewers (see f2RubricSummary).
 */
export function f2Progress(position: F2Position, played: readonly ReplayedChapter[]) {
  const trajectory = f2Trajectory(position);
  if (played.length > trajectory.length || played.some((p, i) => p.chapter.key !== trajectory[i].key)) throw new Error('INVALID_F2_HISTORY');
  const f2 = played.filter(p => p.chapter.order >= F2_FIRST_ORDER);
  const finished = f2.filter(p => p.state.finished);
  let created = 0, recovered = 0, contained = 0, echoesFaced = 0;
  for (const p of f2) {
    for (const e of p.state.events) {
      if (e.node === 'brief') {
        const c = p.chapter.nodes.find(n => n.id === 'brief')!.choices.find(x => x.id === e.choice);
        created += c?.carry?.flags?.length ?? 0;
      }
      if (e.node.startsWith('echo-')) { echoesFaced++; if (e.choice === 'repair') recovered++; else contained++; }
    }
  }
  const world = played.at(-1)?.worldAfter;
  return {
    position, chaptersTotal: trajectory.length, chaptersCompleted: played.filter(p => p.state.finished).length,
    f2ChaptersCompleted: finished.length,
    complexityExperienced: finished.reduce((n, p) => n + tierOf(p.chapter.order) + p.state.events.filter(e => e.node.startsWith('echo-')).length, 0),
    consequencesCreated: created, consequencesFaced: echoesFaced, consequencesRecovered: recovered, consequencesContained: contained,
    openConsequences: world?.flags.filter(f => f.startsWith('f2') || f.startsWith(position + '_debt_')).length ?? 0,
    academicRubric: null, basis: 'fictional_simulation' as const,
    notJobPerformance: true, notHiringAdvice: true, notPromotionAdvice: true,
  };
}

export const F2_RUBRIC_CRITERIA = Object.freeze(['analisis_de_contexto', 'calidad_de_justificacion', 'consideracion_de_stakeholders', 'gestion_de_consecuencias', 'etica_y_transparencia'] as const);
export type RubricScore = Readonly<{reviewerId: string; independent: true; scores: Readonly<Record<typeof F2_RUBRIC_CRITERIA[number], 1|2|3|4>>}>;
/**
 * Academic quality from independent reviewers only (≥2, distinct). Returns a
 * per-criterion median; no single overall score, no ranking, no HR use.
 */
export function f2RubricSummary(reviews: readonly RubricScore[]) {
  if (reviews.length < 2 || new Set(reviews.map(r => r.reviewerId)).size !== reviews.length || reviews.some(r => r.independent !== true)) throw new Error('RUBRIC_NEEDS_INDEPENDENT_REVIEWERS');
  const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  return {reviewers: reviews.length,
    criteria: Object.fromEntries(F2_RUBRIC_CRITERIA.map(c => [c, median(reviews.map(r => r.scores[c]))])),
    basis: 'academic_rubric' as const, notJobPerformance: true, noOverallScore: true};
}
