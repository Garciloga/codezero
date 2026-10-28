/**
 * Compile-time-only guard for narrative role references.
 *
 * This file has no runtime imports or exports. The project TypeScript
 * typecheck must fail whenever narrative personas are treated as canonical
 * professional positions, exception keys drift, or role keys widen to string.
 * It grants no jobs, competencies, access or professional credentials.
 */
import type {CareerPositionKey} from '../../career-guidance.ts';
import type {ROLE_WORKFLOWS} from '../../career-role-workflows.ts';
import type {
  ChapterEditorial, DetroidEditorialRoleKey, DetroidEditorialPersonaKey,
} from './types.ts';
import type {DetroidEditorialRoleException} from './editorial-chapters/role-references.ts';

type IsEqual<A, B> =
  (<T>() => T extends A ? 1 : 2) extends
  (<T>() => T extends B ? 1 : 2) ? true : false;
type Assert<T extends true> = T;

// Public catalogue must remain a typed, finite key inventory.
export type CanonicalRoleCatalogIsExact = Assert<
  IsEqual<keyof typeof ROLE_WORKFLOWS, CareerPositionKey>
>;
export type NarrativeRoleNeverBroadensToString = Assert<
  IsEqual<string extends DetroidEditorialRoleKey ? true : false, false>
>;
export type NarrativePersonaNeverBroadensToString = Assert<
  IsEqual<string extends DetroidEditorialPersonaKey ? true : false, false>
>;

// Narrative personas are editorial-only and cannot silently become official.
export type NarrativePersonaSetIsExplicit = Assert<
  IsEqual<
    DetroidEditorialPersonaKey,
    'operations_manager' | 'individual_professional' | 'learning_development'
  >
>;
export type NarrativePersonasAreNotCanonicalRoles = Assert<
  IsEqual<Extract<DetroidEditorialPersonaKey, CareerPositionKey>, never>
>;

// Every real dossier and the frozen exception manifest must stay aligned.
export type NarrativeDossierUsesClosedRoleKey = Assert<
  IsEqual<ChapterEditorial['role']['positionKey'], DetroidEditorialRoleKey>
>;
export type ManifestMatchesNarrativePersonaSet = Assert<
  IsEqual<DetroidEditorialRoleException['positionKey'], DetroidEditorialPersonaKey>
>;
export type EditorialRoleUnionIsExact = Assert<
  IsEqual<DetroidEditorialRoleKey, CareerPositionKey | DetroidEditorialPersonaKey>
>;
