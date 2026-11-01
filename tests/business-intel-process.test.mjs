import test from 'node:test'; import assert from 'node:assert/strict';
import {beforeAfter, bottlenecks, repetitive, parseMetricImport} from '../lib/features/business-intelligence/domain/process.ts';
test('before/after comparison', () => {
 const p = [{metric:'aht',value:10,period_start:'2026-01-01'},{metric:'aht',value:12,period_start:'2026-02-01'},{metric:'aht',value:8,period_start:'2026-03-01'}];
 const r = beforeAfter(p, 'aht', '2026-03-01'); assert.equal(r.before, 11); assert.equal(r.after, 8); assert.equal(r.improved, true); assert.equal(r.changePct, -27.3);
 assert.equal(beforeAfter(p, 'aht', '2027-01-01').changePct, null);
});
test('bottlenecks and repetitive incidents', () => {
 assert.deepEqual(bottlenecks([{stage:'a',cycle_minutes:10},{stage:'b',cycle_minutes:10},{stage:'c',cycle_minutes:100}]).map(b => b.stage), ['c']);
 assert.deepEqual(repetitive([{category:'Login'},{category:'login '},{category:'LOGIN'},{category:'pago'}]), [{category:'login',count:3}]);
});
test('import validation rejects the whole file on any bad row', () => {
 assert.equal(parseMetricImport('metric,value,period_start\naht,10,2026-01-01\n').length, 1);
 assert.throws(() => parseMetricImport('metric,value,period_start\naht,x,2026-01-01'), /IMPORT_ROW_2/);
 assert.throws(() => parseMetricImport('a,b,c\n'), /IMPORT_HEADER/);
 assert.throws(() => parseMetricImport('metric,value,period_start\n=cmd(),1,2026-01-01'), /IMPORT_ROW/);
});
