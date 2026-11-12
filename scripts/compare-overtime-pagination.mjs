import assert from 'node:assert/strict';
import {overtimeMetricsFixture} from '../tests/helpers/overtime-metrics-fixture.mjs';

const readerFile = process.argv[2];
if (!readerFile) throw Error('Usage: node scripts/compare-overtime-pagination.mjs <baseline-reader.ts>');
for (const options of [{employees: 12, cards: 40, planned: 521}, {}]) {
  const before = overtimeMetricsFixture({...options, readerFile}), after = overtimeMetricsFixture(options);
  const oldResult = await before.read(), result = await after.read();
  if (options.employees) assert.deepEqual(result, oldResult);
  assert.equal(result.items.length, options.employees ?? 1201);
  console.log(JSON.stringify({options, employeesBefore: oldResult.items.length, employeesAfter: result.items.length,
    confirmedBefore: oldResult.items[0].confirmedMinutes, confirmedAfter: result.items[0].confirmedMinutes,
    plannedBefore: oldResult.items[0].plannedMinutes, plannedAfter: result.items[0].plannedMinutes,
    queriesBefore: before.calls.length, queriesAfter: after.calls.length,
    identicalBelowCap: options.employees ? true : undefined}));
}
