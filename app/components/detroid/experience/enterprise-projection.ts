/** Frontend-only aggregate presentation contract. The enterprise service and RLS
 * belong to Frente 4 / integration, and DO NOT exist in this branch yet.
 * Never accept raw participants, team membership or unreviewed scenario payloads.
 */
export type EnterpriseMetricKey = 'participation' | 'coverage';
export type HiddenMetric = {kind: 'withheld'; metric: EnterpriseMetricKey; reason: 'small_group' | 'complementary' | 'unavailable'};
export type PublishedMetric = {kind: 'published'; metric: EnterpriseMetricKey;
  numerator: number; denominator: number; population: number;
  privacyChecked: true};
export type SafeEnterpriseMetric = HiddenMetric | PublishedMetric;
export type CampaignSummary = {id: string; title: string;
  status: 'pending' | 'active' | 'closed';
  scenarioCount: number | null; participation: SafeEnterpriseMetric};
export type ScenarioSummary = {id: string; title: string; version: number;
  state: 'draft' | 'validated' | 'in_review' | 'published' | 'archived';
  assignmentCount: number | null; coverage: SafeEnterpriseMetric};
export type EnterpriseAggregateSnapshot = {
  contractVersion: 1;
  organizationId: string;
  readAt: string;
  privacy: {threshold: 5; complementarySuppressionChecked: true};
  metrics: {participation: SafeEnterpriseMetric; coverage: SafeEnterpriseMetric};
  campaigns: CampaignSummary[];
  scenarios: ScenarioSummary[];
};
export type EnterpriseAnalyticsView =
  | {kind: 'loading' | 'empty' | 'error' | 'denied' | 'unavailable' | 'insufficient'}
  | {kind: 'ready'; source: 'authorized_enterprise_aggregate_v1'; snapshot: EnterpriseAggregateSnapshot};

const ID = /^[a-zA-Z0-9_-]{1,100}$/;
const plain = (v: unknown): v is Record<string,unknown> => v !== null && typeof v === 'object' &&
  !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const keysOnly = (v: Record<string,unknown>, keys: readonly string[]) => Object.keys(v).every(k=>keys.includes(k));
const whole = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const id = (v: unknown): v is string => typeof v === 'string' && ID.test(v) &&
  !['__proto__','constructor','prototype'].includes(v);
const label = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 160;
const date = (v: unknown): v is string => typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;

/** Pure fail-closed shape validator. Does NOT authorize the tenant or prove
 * that the server genuinely applied complementary suppression. */
export function validEnterpriseSnapshot(input: unknown): input is EnterpriseAggregateSnapshot {
  if (!plain(input) || !keysOnly(input,['contractVersion','organizationId','readAt','privacy','metrics','campaigns','scenarios']) ||
    input.contractVersion !== 1 || !id(input.organizationId) || !date(input.readAt) ||
    !plain(input.privacy) || !keysOnly(input.privacy,['threshold','complementarySuppressionChecked']) ||
    input.privacy.threshold !== 5 || input.privacy.complementarySuppressionChecked !== true ||
    !plain(input.metrics) || !keysOnly(input.metrics,['participation','coverage']) ||
    !Array.isArray(input.campaigns) || !Array.isArray(input.scenarios) ||
    input.campaigns.length > 100 || input.scenarios.length > 100) return false;
  const cell = (v: unknown, key: EnterpriseMetricKey): boolean => {
    if (!plain(v) || v.metric !== key) return false;
    if (v.kind === 'withheld') return keysOnly(v,['kind','metric','reason']) &&
      ['small_group','complementary','unavailable'].includes(String(v.reason));
    if (v.kind === 'published') return keysOnly(v,['kind','metric','numerator','denominator','population','privacyChecked']) &&
      v.privacyChecked === true && whole(v.numerator) && whole(v.denominator) &&
      whole(v.population) && v.population >= 5 && v.denominator >= 5 &&
      v.numerator <= v.denominator && v.denominator <= v.population;
    return false;
  };
  if (!cell(input.metrics.participation,'participation') || !cell(input.metrics.coverage,'coverage')) return false;
  const campaignIds=new Set<string>(),scenarioIds=new Set<string>();
  for (const row of input.campaigns) {
    if (!plain(row) || !keysOnly(row,['id','title','status','scenarioCount','participation']) ||
      !id(row.id) || campaignIds.has(row.id) || !label(row.title) ||
      !['pending','active','closed'].includes(String(row.status)) ||
      !(row.scenarioCount === null || whole(row.scenarioCount)) ||
      !cell(row.participation,'participation')) return false;
    campaignIds.add(row.id);
  }
  for (const row of input.scenarios) {
    if (!plain(row) || !keysOnly(row,['id','title','version','state','assignmentCount','coverage']) ||
      !id(row.id) || scenarioIds.has(row.id) || !label(row.title) ||
      !whole(row.version) || row.version < 1 ||
      !['draft','validated','in_review','published','archived'].includes(String(row.state)) ||
      !(row.assignmentCount === null || whole(row.assignmentCount)) ||
      !cell(row.coverage,'coverage')) return false;
    scenarioIds.add(row.id);
  }
  return true;
}

/** No rate for suppressed cells or for an unknown denominator. */
export function enterpriseMetricRate(cell: SafeEnterpriseMetric): number | null {
  if (cell.kind !== 'published' || cell.population < 5 || cell.denominator < 5 ||
    !Number.isSafeInteger(cell.numerator) || !Number.isSafeInteger(cell.denominator) ||
    cell.numerator < 0 || cell.numerator > cell.denominator) return null;
  return Math.round(1000 * cell.numerator / cell.denominator) / 10;
}

export const ENTERPRISE_PAGE_SIZE = 5;
export function enterprisePage<T>(rows: readonly T[], index: number) {
  const total=rows.length, pages=Math.max(1,Math.ceil(total/ENTERPRISE_PAGE_SIZE));
  const page=Number.isFinite(index)?Math.min(pages-1,Math.max(0,Math.trunc(index))):0;
  return {page,pages,total,rows:rows.slice(page*ENTERPRISE_PAGE_SIZE,(page+1)*ENTERPRISE_PAGE_SIZE)};
}
