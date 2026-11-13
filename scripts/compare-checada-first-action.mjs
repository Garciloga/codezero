import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {checadaFixture, clockText, tick} from '../tests/helpers/checada-fixture.mjs';

const baseline = process.argv[2];
if (!baseline) throw Error('Usage: node scripts/compare-checada-first-action.mjs <baseline-checada.tsx>');
const results = [];
for (const [version, componentFile, expected] of [['before', baseline, 2], ['after', 'app/asistencia/checada.tsx', 1]]) {
  test(`synthetic pre-commit double activation: ${version}`, async t => {
    const x = await checadaFixture(t, {componentFile}), button = x.button('Registrar entrada');
    const actions = [button.props.onClick(), button.props.onClick()];
    const feedbackBeforeGPS = clockText(x.render()).includes('Registrando marca…');
    const gpsRequests = x.geoReads();
    for (let i = 0; i < gpsRequests; i++) x.releaseGeo(i);
    await tick(); await tick(); assert.equal(x.posts.length, expected);
    for (let i = 0; i < x.posts.length; i++) x.respond(i);
    await Promise.all(actions);
    const result = {version, gpsRequests, posts: x.posts.length, feedbackBeforeGPS};
    results.push(result); console.log(JSON.stringify(result));
  });
}
after(() => {
  assert.deepEqual(results.map(x => [x.gpsRequests, x.posts]), [[2, 2], [1, 1]]);
  assert.equal(results[1].feedbackBeforeGPS, true);
});
