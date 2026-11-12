import assert from 'node:assert/strict';
import {attendanceTeamFixture} from '../tests/helpers/attendance-team-fixture.mjs';

const pageFile = process.argv[2];
if (!pageFile) throw Error('Usage: node scripts/compare-attendance-team.mjs <baseline-page.tsx>');
for (const options of [{}, {isAdmin: false, canEdit: false}, {noPeriods: true},
  {errorTable: 'tt_organization_settings'}, {errorTable: 'tt_overtime_inbox'}]) {
  const before = attendanceTeamFixture({...options, pageFile}), after = attendanceTeamFixture(options);
  const oldHTML = await before.render(), newHTML = await after.render();
  assert.equal(newHTML, oldHTML); assert.deepEqual(after.events, before.events);
  const queries = fixture => fixture.calls.map(({round, ...query}) => JSON.stringify(query)).sort();
  assert.deepEqual(queries(after), queries(before));
  console.log(JSON.stringify({options, queriesBefore: before.calls.length, queriesAfter: after.calls.length,
    roundsBefore: before.rounds(), roundsAfter: after.rounds(), sameHTML: true, sameQueries: true, sameProps: true}));
}
