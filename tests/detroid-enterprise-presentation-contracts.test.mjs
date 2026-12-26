import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {ENTERPRISE_PRESENTATION_CONTRACTS} from '../lib/detroid/enterprise/presentation-contracts.ts';
import {corporateAnalyticsProjection, CORPORATE_ANALYTICS_CONTRACT} from '../lib/detroid/enterprise/analytics.ts';
import {teamRecommendationProjection, TEAM_RECOMMENDATIONS_CONTRACT} from '../lib/detroid/enterprise/team-recommendations.ts';

const root = new URL('../', import.meta.url);
test('every entry points at a real export and an exported payload type', () => {
  const ids = new Set();
  for (const c of ENTERPRISE_PRESENTATION_CONTRACTS) {
    assert.ok(!ids.has(c.id), 'duplicate ' + c.id); ids.add(c.id);
    const [file, symbol] = c.producer.split('#');
    assert.ok(existsSync(new URL(file, root)), file);
    const src = readFileSync(new URL(file, root), 'utf8');
    assert.match(src, new RegExp('export (async )?function ' + symbol.split('.')[0] + '\\b'), c.producer);
    if (!c.payloadType.startsWith('ReturnType')) {
      const type = c.payloadType.replace('[]', '');
      assert.match(src, new RegExp('export type ' + type + '\\b'), c.payloadType);
    }
    assert.ok(c.privacy.length > 0 && c.presentation.length > 0, c.id);
  }
});
test('versioned entries match what the producers actually emit', () => {
  const byId = Object.fromEntries(ENTERPRISE_PRESENTATION_CONTRACTS.map(c => [c.id, c]));
  const empty = m => ({organizationId: 'org_a', cohortMonth: m, sealedAt: '2026-11-01T00:00:00.000Z', activeMemberIds: [], assignments: [], evaluations: [], trainingAssignments: []});
  const analytics = corporateAnalyticsProjection({...empty('2026-10'), sealedAt: '2026-11-01T00:00:00.000Z'},
    {...empty('2026-09'), sealedAt: '2026-10-01T00:00:00.000Z'}, 'org_a', '2026-10', '2026-11-20T00:00:00.000Z');
  assert.equal(analytics.contract, CORPORATE_ANALYTICS_CONTRACT);
  assert.equal(byId['enterprise.analytics'].versioning.value, analytics.contract);
  const recs = teamRecommendationProjection({organizationId: 'org_a', teamId: 'team_a', cohortMonth: '2026-10',
    sealedAt: '2026-11-01T00:00:00.000Z', activeTeamMemberIds: [], evaluations: []}, new Set(), 'org_a', 'team_a', '2026-10', '2026-11-20T00:00:00.000Z');
  assert.equal(recs.contract, TEAM_RECOMMENDATIONS_CONTRACT);
  assert.equal(byId['enterprise.team-recommendations'].versioning.value, recs.contract);
});
test('unversioned outputs are listed explicitly as gaps (not silently assumed stable)', () => {
  const gaps = ENTERPRISE_PRESENTATION_CONTRACTS.filter(c => c.versioning.kind === 'unversioned').map(c => c.id);
  assert.deepEqual(gaps, ['enterprise.team-view', 'enterprise.team-contributions', 'enterprise.evaluation-receipt', 'enterprise.company-library', 'enterprise.editorial-receipt']);
});
test('suppressed states are never presented as zero', () => {
  for (const id of ['enterprise.analytics', 'enterprise.team-recommendations']) {
    const c = ENTERPRISE_PRESENTATION_CONTRACTS.find(x => x.id === id);
    assert.ok(c.presentation.some(p => p.includes("'suppressed'")), id);
  }
});
