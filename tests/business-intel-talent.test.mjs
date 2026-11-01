import test from 'node:test'; import assert from 'node:assert/strict';
import {validateRequirements, matchProfile, COMPETENCIES} from '../lib/features/business-intelligence/domain/talent.ts';
test('requirements reuse Garciloga Skills competency keys', () => {
 assert.ok(Object.hasOwn(COMPETENCIES, 'communication'));
 assert.throws(() => validateRequirements([{competency: 'astrology', level: 2}])); assert.throws(() => validateRequirements([{competency: 'data', level: 5}]));
});
test('explainable gaps, essential first, readiness needs no essential gap', () => {
 const req = validateRequirements([{competency:'communication',level:3,essential:true},{competency:'data',level:2}]);
 const m = matchProfile({communication: 2, data: 4}, req);
 assert.equal(m.gaps[0].competency, 'communication'); assert.equal(m.ready, false); assert.equal(m.fit, 75);
 assert.ok(m.explanation.some(e => e.includes('cumple')));
 const ok = matchProfile({communication: 3, data: 2}, req); assert.equal(ok.fit, 100); assert.equal(ok.ready, true);
});
test('missing evidence counts as zero, never assumed', () => { assert.equal(matchProfile({}, validateRequirements([{competency:'data',level:2}])).fit, 0); });
