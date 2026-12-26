/** Pure, defensive choice-visibility policy for one Detroid corporate assignment.
 * This is presentation gating only: submit() still enforces permissions,
 * active membership, CAS revision and node/role authorization server-side.
 */
export function canShowTeamChoices(
  assignmentStatus: 'pending' | 'active' | 'closed',
  finished: boolean,
  nodeId: string,
  fictionalActorId: string | null,
  nodeActors: Readonly<Record<string, readonly string[]>>,
): boolean {
  if (assignmentStatus !== 'active' || finished !== false ||
      typeof nodeId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(nodeId) ||
      typeof fictionalActorId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(fictionalActorId) ||
      !nodeActors || typeof nodeActors !== 'object' ||
      !Object.hasOwn(nodeActors, nodeId)) return false;
  const allowed = nodeActors[nodeId];
  return Array.isArray(allowed) && allowed.includes(fictionalActorId);
}
