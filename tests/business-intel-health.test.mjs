import test from 'node:test'; import assert from 'node:assert/strict';
import {healthScore, healthAlerts} from '../lib/features/business-intelligence/domain/health.ts';
const base = {satisfaction: 5, openIncidents: 0, highSeverityOpen: 0, overdueCommitments: 0, daysToRenewal: 200, relationship: 'strong'};
test('healthy account is low risk with full coverage', () => { const s = healthScore(base); assert.equal(s.level, 'low'); assert.equal(s.risk, 0); assert.equal(s.coverage, 100); });
test('risk factors raise level and are explained', () => {
 const f = {satisfaction: 2, openIncidents: 2, highSeverityOpen: 1, overdueCommitments: 2, daysToRenewal: 20, relationship: 'strained'};
 const s = healthScore(f); assert.equal(s.level, 'high'); assert.equal(s.factors.length, 5);
 assert.ok(healthAlerts('ACME', s, f).some(a => a.includes('Renovación en 20')));
});
test('missing data is never imputed', () => {
 const s = healthScore({...base, satisfaction: null, daysToRenewal: null}); assert.deepEqual(s.missing, ['satisfaction', 'renewal']); assert.equal(s.coverage, 60); assert.notEqual(s.level, 'insufficient_data');
 const t = healthScore({...base, satisfaction: null, daysToRenewal: null}, [{key:'s',label:'s',weight:50,kind:'satisfaction'},{key:'r',label:'r',weight:50,kind:'relationship'}]);
 assert.equal(t.level, 'insufficient_data'); assert.equal(t.risk, null);
});
