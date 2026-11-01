import test from 'node:test'; import assert from 'node:assert/strict';
import {validateTemplate, scoreAudit, canTransition, errorAnalysis, teamTrend} from '../lib/features/business-intelligence/domain/quality.ts';
const crit = validateTemplate([{key:'saludo',label:'Saludo',weight:20},{key:'diag',label:'Diagnóstico',weight:40,critical:true},{key:'cierre',label:'Cierre',weight:40}]);
test('weighted score', () => { assert.equal(scoreAudit(crit, [{key:'saludo',score:100},{key:'diag',score:50},{key:'cierre',score:75}]).score, 70); });
test('N/A excluded from weights', () => { assert.equal(scoreAudit(crit, [{key:'saludo',score:-1},{key:'diag',score:50},{key:'cierre',score:100}]).score, 75); });
test('critical zero forces zero and is explained', () => { const r = scoreAudit(crit, [{key:'saludo',score:100},{key:'diag',score:0},{key:'cierre',score:100}]); assert.equal(r.score, 0); assert.deepEqual(r.criticalFailed, ['diag']); });
test('rejects bad templates and scores', () => {
 assert.throws(() => validateTemplate([{key:'a',label:'x',weight:1}])); assert.throws(() => validateTemplate([{key:'ab',label:'xx',weight:0}]));
 assert.throws(() => validateTemplate([{key:'ab',label:'xx',weight:1},{key:'ab',label:'yy',weight:1}]));
 assert.throws(() => scoreAudit(crit, [{key:'saludo',score:101},{key:'diag',score:1},{key:'cierre',score:1}]));
 assert.throws(() => scoreAudit(crit, [{key:'saludo',score:1}]), /MISSING_SCORE/);
});
test('appeal workflow transitions', () => { assert.ok(canTransition('completed','appealed')); assert.ok(canTransition('appealed','reviewed')); assert.ok(!canTransition('reviewed','appealed')); });
test('error analysis and team trend', () => {
 assert.deepEqual(errorAnalysis([{scores:[{key:'diag',score:10},{key:'cierre',score:90}]},{scores:[{key:'diag',score:20}]}]), [{key:'diag',count:2}]);
 assert.deepEqual(teamTrend([{team:'A',score:80,audited_at:'2026-10-02'},{team:'A',score:60,audited_at:'2026-10-20'},{team:'A',score:null,audited_at:'2026-10-21'}]), [{team:'A',month:'2026-10',average:70,audits:2}]);
});
