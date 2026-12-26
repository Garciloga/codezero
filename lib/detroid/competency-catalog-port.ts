import {createHash} from 'node:crypto';
import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';
import {utcAfter, utcBefore} from './utc-precision.ts';

/**
 * Read-only bridge from the CANONICAL competency matrix to other Detroid fronts
 * (first consumer: detroid.enterprise.team-recommendations v2). It never copies the
 * matrix, never scores, never awards and its output is never evidence.
 */
export const COMPETENCY_CATALOG_PORT_CONTRACT = 'detroid.competencies.catalog-port/v1' as const;

/** Deterministic fingerprint of the canonical matrix keys. Changes whenever the matrix changes. */
export const MATRIX_REVISION: string = createHash('sha256')
  .update(JSON.stringify(Object.keys(COMPETENCIES).sort()))
  .digest('hex').slice(0, 32);

/** Built by a trusted, RLS-scoped server reader of the organization's published catalog. */
export type OrganizationActivityCatalog = {
  organizationId: string;
  revision: string;
  checkedAt: string;
  complete: true;
  items: readonly {
    id: string;
    publication: 'published' | 'draft' | 'archived';
    featureEnabled: boolean;
    competencies: readonly string[];
  }[];
};
export type ResolvedActivityCompetencies = {
  contract: typeof COMPETENCY_CATALOG_PORT_CONTRACT;
  activityKey: string;
  competencyKeys: CompetencyKey[];
  matrixRevision: string;
  catalogRevision: string;
  /** Context for formative suggestions only — not verified competence. */
  kind: 'formative_context';
  isEvidence: false;
};
export interface CompetencyCatalogPort {
  readonly contract: typeof COMPETENCY_CATALOG_PORT_CONTRACT;
  readonly organizationId: string;
  readonly matrixRevision: string;
  readonly catalogRevision: string;
  /** null for unknown, unpublished, disabled or withdrawn activities. */
  resolve(activityKey: string): ResolvedActivityCompetencies | null;
  /** Consumers call this before responding; throws if the matrix or catalog moved. */
  assertCurrent(matrixRevision: string, catalogRevision: string): void;
}

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const MAX_ITEMS = 5000;
const FRESH_MS = 120000;
const goodId = (v: unknown): v is string =>
  typeof v === 'string' && ID.test(v) && !['__proto__', 'constructor', 'prototype'].includes(v);
const isKey = (v: unknown): v is CompetencyKey => typeof v === 'string' && Object.hasOwn(COMPETENCIES, v);

/** Fails closed on any cross-organization, stale, incomplete or off-matrix snapshot. */
export function createCompetencyCatalogPort(
  catalog: OrganizationActivityCatalog, organizationId: string, now: Date = new Date(),
): CompetencyCatalogPort {
  if (!goodId(organizationId) || !(now instanceof Date) || !Number.isFinite(now.getTime()))
    throw Error('INVALID_CATALOG_PORT_REQUEST');
  if (!catalog || catalog.complete !== true || catalog.organizationId !== organizationId ||
    !goodId(catalog.revision) || typeof catalog.checkedAt !== 'string' || !STAMP.test(catalog.checkedAt) ||
    utcAfter(catalog.checkedAt, now.toISOString()) ||
    utcBefore(catalog.checkedAt, new Date(now.getTime() - FRESH_MS).toISOString()) ||
    !Array.isArray(catalog.items) || catalog.items.length > MAX_ITEMS) throw Error('CATALOG_UNAVAILABLE');

  const byId = new Map<string, CompetencyKey[]>();
  for (const item of catalog.items) {
    if (!item || !goodId(item.id) || byId.has(item.id) ||
      !['published', 'draft', 'archived'].includes(item.publication) || typeof item.featureEnabled !== 'boolean' ||
      !Array.isArray(item.competencies) || item.competencies.length === 0 ||
      new Set(item.competencies).size !== item.competencies.length ||
      // Off-matrix keys mean a second, divergent matrix somewhere: refuse the whole snapshot.
      !item.competencies.every(isKey)) throw Error('INVALID_CATALOG_SNAPSHOT');
    if (item.publication === 'published' && item.featureEnabled)
      byId.set(item.id, [...(item.competencies as readonly CompetencyKey[])].sort());
    else byId.set(item.id, []); // known but not resolvable
  }
  const catalogRevision = catalog.revision;
  return Object.freeze({
    contract: COMPETENCY_CATALOG_PORT_CONTRACT,
    organizationId,
    matrixRevision: MATRIX_REVISION,
    catalogRevision,
    resolve(activityKey: string): ResolvedActivityCompetencies | null {
      if (!goodId(activityKey)) return null;
      const keys = byId.get(activityKey);
      if (!keys || keys.length === 0) return null;
      return {contract: COMPETENCY_CATALOG_PORT_CONTRACT, activityKey, competencyKeys: [...keys],
        matrixRevision: MATRIX_REVISION, catalogRevision, kind: 'formative_context', isEvidence: false};
    },
    assertCurrent(matrixRevision: string, revision: string): void {
      if (matrixRevision !== MATRIX_REVISION || revision !== catalogRevision) throw Error('STALE_COMPETENCY_CATALOG');
    },
  });
}
