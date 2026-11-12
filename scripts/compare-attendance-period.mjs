import assert from 'node:assert/strict';
import {attendanceTeamFixture} from '../tests/helpers/attendance-team-fixture.mjs';

const pageFile = process.argv[2];
if (!pageFile) throw Error('Usage: node scripts/compare-attendance-period.mjs <baseline-page.tsx>');
for (const options of [{}, {isAdmin: false, canEdit: false}, {noPeriods: true},
  {periodCardCount: 1501, periodSignoffCount: 1101, lastCardEmployee: true}]) {
  const before = attendanceTeamFixture({...options, pageFile}), after = attendanceTeamFixture(options);
  const oldHTML = await before.render(), html = await after.render();
  const large = !!options.periodCardCount;
  if (!large) {assert.equal(html, oldHTML); assert.deepEqual(after.events, before.events);}
  else {
    assert.ok(oldHTML.includes('8000.0')); assert.ok(html.includes('12000.0'));
    assert.ok(!before.events.some(e => e.label === 'sign' && e.props.employeeId === 'employee-01100'));
    assert.ok(after.events.some(e => e.label === 'sign' && e.props.employeeId === 'employee-01100' && e.props.status === 'SUPERVISOR_APPROVED'));
  }
  console.log(JSON.stringify({options, identicalBelowCap: !large, queriesBefore: before.calls.length,
    queriesAfter: after.calls.length, roundsBefore: before.rounds(), roundsAfter: after.rounds(),
    firstEmployeeHoursBefore: large ? 8000 : undefined, firstEmployeeHoursAfter: large ? 12000 : undefined,
    recoveredLastSignature: large ? true : undefined}));
}
