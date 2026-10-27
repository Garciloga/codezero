import type {compareSavedAttempts} from '../../../../lib/detroid/saved-comparison';

/** The pure engine result; this type does NOT imply the viewer is authorized. */
export type SavedComparison = ReturnType<typeof compareSavedAttempts>;
export type ComparisonView =
  | {kind: 'loading' | 'empty' | 'error' | 'denied' | 'unavailable'}
  | {kind: 'ready'; source: 'authorized_personal_comparison'; comparison: SavedComparison};

export const COMPARISON_PAGE_SIZE = 6;
export type ComparisonPage = {
  page: number; pageCount: number; start: number; end: number; total: number;
  rows: SavedComparison['decisions'];
};

const record = (item: unknown): item is Record<string, unknown> => item !== null && typeof item === 'object' && !Array.isArray(item);
const validRef = (ref: SavedComparison['left']) => record(ref) &&
  typeof ref.id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(ref.id) &&
  Number.isSafeInteger(ref.revision) && ref.revision >= 0;
const validSide = (side: SavedComparison['decisions'][number]['left']) => side === null || (record(side) &&
  Number.isSafeInteger(side.sequence) && side.sequence > 0 &&
  typeof side.choice === 'string' && typeof side.label === 'string' &&
  typeof side.reason === 'string' && Number.isFinite(side.confidence) &&
  side.confidence >= 0 && side.confidence <= 100 &&
  (side.assistance === 'guided' || side.assistance === 'independent')
);
const validAssistance = (item: {guided: number; independent: number}) => record(item) &&
  Number.isSafeInteger(item.guided) && item.guided >= 0 &&
  Number.isSafeInteger(item.independent) && item.independent >= 0;

/** Defense-in-depth for an already authorized pair. NOT an authentication guard. */
export function validComparison(value: SavedComparison | null | undefined): value is SavedComparison {
  if (!value || value.kind !== 'saved_attempt_comparison' || value.basis !== 'same_scenario_version' ||
    value.sameCase !== true || value.requiresReview !== true || value.grantsIndependentEvidence !== false ||
    typeof value.scenario !== 'string' || !value.scenario.trim() ||
    !Number.isSafeInteger(value.version) || value.version < 1 ||
    !value.left || !value.right || !validRef(value.left) || !validRef(value.right) ||
    value.left.id === value.right.id || !Array.isArray(value.decisions) || !Array.isArray(value.metrics) ||
    !value.assistance || !validAssistance(value.assistance.left) || !validAssistance(value.assistance.right)) return false;
  const ids = new Set<string>();
  for (const row of value.decisions) {
    if (!row || typeof row.node !== 'string' || !row.node || typeof row.title !== 'string' ||
      ids.has(row.node) || !validSide(row.left) || !validSide(row.right)) return false;
    ids.add(row.node);
    const comparable = row.left !== null && row.right !== null;
    if (!comparable && (row.choiceChanged !== null || row.assistanceChanged !== null)) return false;
    if (comparable && (row.choiceChanged !== (row.left!.choice !== row.right!.choice) ||
        row.assistanceChanged !== (row.left!.assistance !== row.right!.assistance))) return false;
  }
  const metrics = new Set<string>();
  for (const metric of value.metrics) {
    if (!metric || typeof metric.metric !== 'string' || !metric.metric || metrics.has(metric.metric) ||
      !Number.isFinite(metric.left) || !Number.isFinite(metric.right) || !Number.isFinite(metric.difference) ||
      Math.abs((metric.right - metric.left) - metric.difference) > Math.max(1, Math.abs(metric.difference)) * 1e-9) return false;
    metrics.add(metric.metric);
  }
  return true;
}

export function comparisonPage(decisions: SavedComparison['decisions'], requestedPage: number): ComparisonPage {
  const total = decisions.length;
  const pageCount = Math.max(1, Math.ceil(total / COMPARISON_PAGE_SIZE));
  const page = Number.isFinite(requestedPage) ? Math.max(0, Math.min(pageCount - 1, Math.trunc(requestedPage))) : 0;
  const start = page * COMPARISON_PAGE_SIZE;
  const end = Math.min(total, start + COMPARISON_PAGE_SIZE);
  return {page, pageCount, start, end, total, rows: decisions.slice(start, end)};
}
