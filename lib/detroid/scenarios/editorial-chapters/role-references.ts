/**
 * EDITOR ONLY. Narrative chapter personas missing from the current canonical
 * Garciloga role catalog. This is a review register, NOT an alias map, a set of
 * product positions, an entitlement or a competency evaluation mechanism.
 *
 * In particular, a "positionKey" printed in a dossier does not authorize
 * a learner-role assignment or generate a professional evidence record.
 */
export const DETROID_EDITORIAL_ROLE_EXCEPTIONS = Object.freeze([
  Object.freeze({
    chapterNumber: 16,
    positionKey: 'operations_manager',
    reason: 'Narrative operations-management context is not in ROLE_WORKFLOWS; map only after product and competency review.',
    status: 'editorial_persona_only' as const,
    requiresHumanMapping: true as const,
  }),
  Object.freeze({
    chapterNumber: 17,
    positionKey: 'operations_manager',
    reason: 'Operational recovery leadership is an editorial setting, not a canonical employment position.',
    status: 'editorial_persona_only' as const,
    requiresHumanMapping: true as const,
  }),
  Object.freeze({
    chapterNumber: 18,
    positionKey: 'operations_manager',
    reason: 'Process-quality leadership has no approved canonical role key yet.',
    status: 'editorial_persona_only' as const,
    requiresHumanMapping: true as const,
  }),
  Object.freeze({
    chapterNumber: 19,
    positionKey: 'individual_professional',
    reason: 'Cross-role exploration is intentionally a generic learner perspective, never an assigned job.',
    status: 'editorial_persona_only' as const,
    requiresHumanMapping: true as const,
  }),
  Object.freeze({
    chapterNumber: 21,
    positionKey: 'learning_development',
    reason: 'Learning and development coordinator is absent from the present canonical position inventory.',
    status: 'editorial_persona_only' as const,
    requiresHumanMapping: true as const,
  }),
  Object.freeze({
    chapterNumber: 23,
    positionKey: 'operations_manager',
    reason: 'Unseen operations-transfer exercise uses a fictional coordinating persona, not an approved catalog role.',
    status: 'editorial_persona_only' as const,
    requiresHumanMapping: true as const,
  }),
  Object.freeze({
    chapterNumber: 24,
    positionKey: 'individual_professional',
    reason: 'A voluntary development plan does not identify or grant a single canonical job position.',
    status: 'editorial_persona_only' as const,
    requiresHumanMapping: true as const,
  }),
] as const);

export type DetroidEditorialRoleException = typeof DETROID_EDITORIAL_ROLE_EXCEPTIONS[number];
