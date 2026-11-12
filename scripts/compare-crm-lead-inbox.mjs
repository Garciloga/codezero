import assert from 'node:assert/strict';
import {inboxFixture, leadRows, stateRows} from '../tests/helpers/crm-lead-inbox-fixture.mjs';

const readerFile = process.argv[2];
if (!readerFile) throw Error('Usage: node scripts/compare-crm-lead-inbox.mjs <baseline-reader.ts>');
const scenarios = [
  {name: 'empty', leads: 0, states: 0, filter: 'pending', cap: 200},
  ...['all', 'pending', 'read', 'archived', 'everything'].map(filter => ({name: filter, leads: 1201, states: 901, filter, cap: 200})),
  {name: 'full-export', leads: 1201, states: 901, filter: 'everything', cap: 10000},
  {name: 'bounded-history', leads: 10001, states: 10001, filter: 'everything', cap: 200},
];
for (const scenario of scenarios) {
  const options = {leads: leadRows(scenario.leads), states: stateRows(scenario.states)};
  const before = inboxFixture({...options, readerFile}), after = inboxFixture(options);
  const old = await before.read(scenario.filter, scenario.cap), current = await after.read(scenario.filter, scenario.cap);
  assert.deepEqual(current, old);
  const queries = x => x.calls.map(q => JSON.stringify(q)).sort();
  assert.deepEqual(queries(after), queries(before));
  console.log(JSON.stringify({scenario: scenario.name, queriesBefore: before.calls.length, queriesAfter: after.calls.length,
    wavesBefore: before.stats.waves, wavesAfter: after.stats.waves,
    decoratedBefore: before.stats.decorated, decoratedAfter: after.stats.decorated,
    sameOutput: true, sameQueries: true,
    scope: 'synthetic scheduler barriers and object spreads; not latency, heap bytes or field Web Vitals'}));
}
