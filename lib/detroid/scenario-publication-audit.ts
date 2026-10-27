import {validateScenario, type Scenario} from './engine.ts';

/** Static, deterministic editorial checks for Detroid's future corporate scenario editor.
 * This is NOT a publication authorization, security boundary, or learner assessment.
 * All inputs must be trusted server-side scenario drafts, not user-supplied output metrics.
 */
export type AuditFinding = {
  code: 'DEAD_DELAYED_EFFECT' | 'CONDITIONAL_DELAYED_EFFECT' | 'DUPLICATE_CHOICE_LABEL';
  severity: 'blocker' | 'warning';
  node: string;
  choice: string;
  target?: string;
  otherChoice?: string;
};

export type PublicationAudit = {
  scenario: string;
  version: number;
  hasBlockingIssues: boolean;
  stats: {
    nodes: number;
    choices: number;
    terminalNodes: number;
    shortestRouteDecisions: number;
    longestRouteDecisions: number;
    completedRoutes: number | null;
    routesCappedAt: number;
  };
  findings: AuditFinding[];
};

const ROUTE_CAP = 1_000_000n;

/**
 * Detect effects that can never fire, effects that depend on a later route choice,
 * and visually indistinguishable choices. The existing engine validates IDs,
 * transitions, metric deltas, DAG structure, and terminal contracts first.
 *
 * Count paths with bounded dynamic programming (no exponential path enumeration).
 * Reaching ROUTE_CAP + 1 means "more than one million", not an exact count.
 */
export function auditScenarioForPublication(scenario: Scenario): PublicationAudit {
  validateScenario(scenario);
  const byId = new Map(scenario.nodes.map(node => [node.id, node]));
  // Reverse topological order via Kahn's algorithm: children before parents.
  // Nodes with multiple incoming paths are processed just once.
  const parents = new Map<string, string[]>();
  const remaining = new Map<string, number>();
  for (const node of scenario.nodes) {
    const successors = new Set(node.choices.map(choice => choice.next));
    remaining.set(node.id, successors.size);
    for (const child of successors) {
      const callers = parents.get(child) ?? [];
      callers.push(node.id);
      parents.set(child, callers);
    }
  }
  const queue = scenario.nodes.filter(node => remaining.get(node.id) === 0).map(node => node.id);
  const order: string[] = [];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const id = queue[cursor];
    order.push(id);
    for (const parent of parents.get(id) ?? []) {
      const next = remaining.get(parent)! - 1;
      remaining.set(parent, next);
      if (next === 0) queue.push(parent);
    }
  }
  const pathStats = new Map<string, {min: number; max: number; routes: bigint}>();
  for (const id of order) {
    const node = byId.get(id)!;
    if (node.terminal) { pathStats.set(id, {min: 0, max: 0, routes: 1n}); continue; }
    let routes = 0n, min = Infinity, max = -Infinity;
    for (const choice of node.choices) {
      const path = pathStats.get(choice.next)!;
      routes += path.routes;
      if (routes > ROUTE_CAP) routes = ROUTE_CAP + 1n;
      min = Math.min(min, 1 + path.min);
      max = Math.max(max, 1 + path.max);
    }
    pathStats.set(id, {min, max, routes});
  }
  const effectsByTarget = new Map<string, Array<{node: string; choice: string; successor: string}>>();
  const findings: AuditFinding[] = [];
  let choices = 0;
  for (const node of scenario.nodes) {
    choices += node.choices.length;
    const labels = new Map<string, string>();
    for (const choice of node.choices) {
      const label = choice.label.trim().normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('es');
      const first = labels.get(label);
      if (first !== undefined) {
        findings.push({code: 'DUPLICATE_CHOICE_LABEL', severity: 'warning', node: node.id, choice: choice.id, otherChoice: first});
      } else labels.set(label, choice.id);
      for (const effect of choice.later ?? []) {
        const uses = effectsByTarget.get(effect.at) ?? [];
        uses.push({node: node.id, choice: choice.id, successor: choice.next});
        effectsByTarget.set(effect.at, uses);
      }
    }
  }
  for (const [target, uses] of effectsByTarget) {
    const canReach = new Map<string, boolean>();
    const mustReach = new Map<string, boolean>();
    for (const id of order) {
      const node = byId.get(id)!;
      const reached = id === target;
      canReach.set(id, reached || node.choices.some(choice => canReach.get(choice.next) === true));
      mustReach.set(id, reached || (!node.terminal && node.choices.every(choice => mustReach.get(choice.next) === true)));
    }
    for (const use of uses) {
      if (!canReach.get(use.successor)) {
        findings.push({code: 'DEAD_DELAYED_EFFECT', severity: 'blocker', node: use.node, choice: use.choice, target});
      } else if (!mustReach.get(use.successor)) {
        findings.push({code: 'CONDITIONAL_DELAYED_EFFECT', severity: 'warning', node: use.node, choice: use.choice, target});
      }
    }
  }
  const paths = pathStats.get(scenario.start)!;
  // Stable ordering so CI reports do not depend on Map traversal or edits to
  // unrelated nodes. Codes are machine-consumable by an eventual editor.
  findings.sort((a, b) =>
    a.node.localeCompare(b.node) || a.choice.localeCompare(b.choice) ||
    a.code.localeCompare(b.code) || (a.target ?? '').localeCompare(b.target ?? '')
  );
  return {
    scenario: scenario.id,
    version: scenario.version,
    hasBlockingIssues: findings.some(finding => finding.severity === 'blocker'),
    stats: {
      nodes: scenario.nodes.length,
      choices,
      terminalNodes: scenario.nodes.filter(node => node.terminal).length,
      shortestRouteDecisions: paths.min,
      longestRouteDecisions: paths.max,
      completedRoutes: paths.routes > ROUTE_CAP ? null : Number(paths.routes),
      routesCappedAt: Number(ROUTE_CAP),
    },
    findings,
  };
}
