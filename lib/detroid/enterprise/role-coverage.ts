/**
 * Every nonterminal node in a published scenario must have at least one assigned
 * fictional actor authorized to decide at that node. This includes alternative
 * branches; a reachable but unassigned branch can deadlock the whole team.
 *
 * The native Detroid engine/editor validate the graph. This helper does not
 * replace scenario validation or authenticated participant/role checks.
 */
export type CoverageScenario = {
  nodes: readonly {id: string; terminal?: boolean; choices: readonly unknown[]}[];
};

export function hasTeamActorCoverage(
  scenario: CoverageScenario,
  nodeActors: Readonly<Record<string, readonly string[]>>,
  assignedActorIds: readonly string[],
): boolean {
  if (!scenario || !Array.isArray(scenario.nodes) || !scenario.nodes.length ||
      !nodeActors || typeof nodeActors !== 'object' || Array.isArray(nodeActors) ||
      !Array.isArray(assignedActorIds) || assignedActorIds.length === 0) return false;
  const actors = new Set<string>();
  for (const actor of assignedActorIds) {
    if (typeof actor !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(actor) ||
        actors.has(actor)) return false;
    actors.add(actor);
  }
  for (const node of scenario.nodes) {
    if (!node || typeof node.id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(node.id) ||
        !Array.isArray(node.choices) || (node.terminal ? node.choices.length !== 0 : node.choices.length === 0)) return false;
    if (node.terminal) continue;
    if (!Object.hasOwn(nodeActors, node.id)) return false;
    const authorized = nodeActors[node.id];
    if (!Array.isArray(authorized) || !authorized.some(actor => actors.has(actor))) return false;
  }
  return true;
}
