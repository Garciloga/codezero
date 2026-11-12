import assert from 'node:assert/strict';
import {sdkInboxFixture, leadRows, stateRows} from '../tests/helpers/crm-lead-inbox-fixture.mjs';

const readerFile = process.argv[2];
if (!readerFile) throw Error('Usage: node scripts/compare-crm-lead-pagination.mjs <baseline-reader.ts>');
for (const scenario of [
  {name: 'small', leads: 12, states: 9, apiCap: 500, sameOutput: true},
  {name: 'exact-full-pages', leads: 1000, states: 1000, apiCap: 500, sameOutput: true},
  {name: 'reduced-api-cap', leads: 1201, states: 901, apiCap: 100, sameOutput: false},
]) {
  const options = {leads: leadRows(scenario.leads), states: stateRows(scenario.states), apiCap: scenario.apiCap};
  const before = sdkInboxFixture({...options, readerFile}), after = sdkInboxFixture(options);
  const old = await before.read('everything', 10000), current = await after.read('everything', 10000);
  assert.equal(current.items.length, scenario.leads);
  assert.equal(new Set(current.items.map(row => row.id)).size, scenario.leads);
  if (scenario.sameOutput) assert.deepEqual(current, old);
  else {assert.equal(old.items.length, scenario.apiCap); assert.equal(current.archived, 301); assert.equal(current.pending, 300);}
  console.log(JSON.stringify({scenario: scenario.name, queriesBefore: before.requests.length, queriesAfter: after.requests.length,
    intakeRowsBefore: old.items.length, intakeRowsAfter: current.items.length,
    pendingBefore: old.pending, pendingAfter: current.pending, archivedBefore: old.archived, archivedAfter: current.archived,
    sameOutput: scenario.sameOutput, exactCountsAfter: after.requests.filter(r => r.prefer === 'count=exact').length,
    scope: 'actual SDK with mocked HTTP; completeness/query counts, not SQL latency or Web Vitals'}));
}
