import assert from 'node:assert/strict';
import {attendanceTeamFixture} from '../tests/helpers/attendance-team-fixture.mjs';

const pageFile = process.argv[2];
if (!pageFile) throw Error('Usage: node scripts/compare-attendance-directory.mjs <baseline-page.tsx>');
for (const options of [{}, {isAdmin: false, canEdit: false}, {noPeriods: true},
  {employeeCount: 1501, openSessionCount: 1101}]) {
  const before = attendanceTeamFixture({...options, pageFile}), after = attendanceTeamFixture(options);
  const oldHTML = await before.render(), html = await after.render();
  const large = !!options.employeeCount;
  if (!large) {assert.equal(html, oldHTML); assert.deepEqual(after.events, before.events);}
  else {
    assert.ok(oldHTML.includes('En turno ahora (1000)')); assert.ok(html.includes('En turno ahora (1101)'));
    assert.ok(!oldHTML.includes('Persona 1100 (1101)')); assert.ok(html.includes('Persona 1100 (1101)'));
  }
  console.log(JSON.stringify({options, identicalBelowCap: !large, queriesBefore: before.calls.length,
    queriesAfter: after.calls.length, roundsBefore: before.rounds(), roundsAfter: after.rounds(),
    sessionsBefore: large ? 1000 : undefined, sessionsAfter: large ? 1101 : undefined,
    recoveredLastSessionName: large ? true : undefined}));
}
