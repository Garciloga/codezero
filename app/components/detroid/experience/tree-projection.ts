import type {Journey} from '../../../../lib/detroid/retrospective';

/** A bounded presentation window; it never reconstructs hidden scenario nodes. */
export const TREE_WINDOW_SIZE = 7;
export type TreeLink = {
  from: number;
  to: number;
  kind: 'path' | 'observed_cause';
  causeSequence: number | null;
};
export type TreeWindow = {
  start: number;
  end: number;
  total: number;
  center: number;
  nodes: {index: number; node: Journey['nodes'][number]}[];
  links: TreeLink[];
  hasPrevious: boolean;
  hasNext: boolean;
};

/** Clamps caller-supplied indices even when a saved journey was replaced. */
export function clampTreeIndex(index: number, total: number): number {
  if (!Number.isSafeInteger(total) || total <= 0) return 0;
  if (!Number.isFinite(index)) return 0;
  return Math.min(total - 1, Math.max(0, Math.trunc(index)));
}

export function projectTreeWindow(
  journey: Pick<Journey, 'nodes' | 'edges'>,
  selected: number,
  windowSize = TREE_WINDOW_SIZE,
): TreeWindow {
  const total = journey.nodes.length;
  const center = clampTreeIndex(selected, total);
  const size = Number.isSafeInteger(windowSize) ? Math.max(1, Math.min(12, windowSize)) : TREE_WINDOW_SIZE;
  const start = Math.max(0, Math.min(center - Math.floor(size / 2), total - size));
  const end = Math.min(total, start + size);
  const nodes = journey.nodes.slice(start, end).map((node, offset) => ({index: start + offset, node}));
  const sequenceToIndex = new Map<number, number>();
  for (const {index, node} of nodes) {
    const sequence = node.decision?.sequence;
    if (sequence !== undefined && Number.isSafeInteger(sequence) && sequence > 0) sequenceToIndex.set(sequence, index);
  }
  const links: TreeLink[] = [];
  for (const {index, node} of nodes) {
    const nextIndex = index + 1;
    const next = journey.nodes[nextIndex];
    const sequence = node.decision?.sequence;
    // Every drawn route must be explicitly authorized by the Journey edges.
    if (sequence !== undefined && nextIndex < end && next && journey.edges.some(edge =>
      edge.sequence === sequence && edge.from === node.id && edge.to === next.id)) {
      links.push({from: index, to: nextIndex, kind: 'path', causeSequence: null});
    }
    for (const effect of node.decision?.effects ?? []) {
      if (effect.observedSequence !== sequence) continue;
      const from = sequenceToIndex.get(effect.causeSequence);
      if (from === undefined || from >= index) continue;
      // These are historical effects that the authorized projection marked as observed.
      if (!links.some(link => link.kind === 'observed_cause' && link.from === from && link.to === index)) {
        links.push({from, to: index, kind: 'observed_cause', causeSequence: effect.causeSequence});
      }
    }
  }
  return {start, end, total, center, nodes, links, hasPrevious: start > 0, hasNext: end < total};
}

/** A cause outside the visible window remains navigable via sequence, not fabricated. */
export function indexForRecordedSequence(journey: Pick<Journey, 'nodes'>, sequence: number): number | null {
  if (!Number.isSafeInteger(sequence) || sequence < 1) return null;
  const index = journey.nodes.findIndex(node => node.decision?.sequence === sequence);
  return index < 0 ? null : index;
}
