import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, chmodSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

const script = readFileSync(new URL('../mobile/ios/build-ios.sh', import.meta.url), 'utf8');
function run({fail = '', device = false, empty = false, udid, args} = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'garciloga-ios-'));
  try {
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    writeFileSync(join(dir, 'build-ios.sh'), script);
    const commands = {
      xcodegen: '#!/bin/bash\nexit 0\n',
      xcrun: `#!/bin/bash\necho '${JSON.stringify({devices: {'com.apple.CoreSimulator.SimRuntime.iOS-18-0': empty ? [] : [
        {name:'iPhone 16', udid:'11111111-1111-1111-1111-111111111111', isAvailable:true, state:'Shutdown'},
        {name:'iPhone 16', udid:'22222222-2222-2222-2222-222222222222', isAvailable:true, state:'Booted'}
      ]}})}'\n`,
      xcodebuild: `#!/bin/bash
printf '%s\\n' "$*" >> "$TRACE"
if [ "$1" = "-version" ]; then echo 'Xcode test fixture'; exit 0; fi
phase=simulator
if [[ "$*" == *' test' ]]; then phase=tests; fi
if [[ "$*" == *'generic/platform=iOS'* ]]; then phase=device; fi
# Deliberately print a misleading success marker before failing.
echo 'BUILD SUCCEEDED; TEST SUCCEEDED'
if [ "$phase" = "$FAIL_PHASE" ]; then echo 'synthetic failure' >&2; exit 65; fi
exit 0
`
    };
    for (const [name, body] of Object.entries(commands)) {
      const path = join(bin, name); writeFileSync(path, body); chmodSync(path, 0o755);
    }
    const env = {...process.env, PATH: bin + ':' + process.env.PATH, TRACE: join(dir, 'trace'), FAIL_PHASE: fail};
    delete env.GARCILOGA_SIMULATOR_UDID;
    if (udid !== undefined) env.GARCILOGA_SIMULATOR_UDID = udid;
    const result = spawnSync('bash', [join(dir,'build-ios.sh'), ...(args ?? (device ? ['--device'] : []))], {env, encoding:'utf8'});
    let trace = ''; try {trace = readFileSync(env.TRACE,'utf8');} catch {}
    return {...result, trace};
  } finally { rmSync(dir, {recursive:true, force:true}); }
}

test('iOS release uses the booted simulator UDID and runs build and tests', () => {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.trace, /id=22222222-2222-2222-2222-222222222222/);
  assert.match(result.trace, /CODE_SIGNING_ALLOWED=NO test/);
  assert.doesNotMatch(result.trace, /generic\/platform=iOS|allowProvisioningUpdates/);
});
for (const phase of ['simulator','tests','device']) {
  test(`iOS release fails on ${phase} exit code despite success markers`, () => {
    const result = run({fail:phase, device:true});
    assert.equal(result.status, 65);
    assert.doesNotMatch(result.stdout, /✓/);
    assert.match(result.stdout, /synthetic failure/);
    if (phase === 'simulator') assert.doesNotMatch(result.trace, /CODE_SIGNING_ALLOWED=NO test/);
    if (phase !== 'device') assert.doesNotMatch(result.trace, /generic\/platform=iOS/);
  });
}
test('iOS device build succeeds only after simulator build and tests', () => {
  const result = run({device:true});
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.trace, /CODE_SIGNING_ALLOWED=NO test[\s\S]*generic\/platform=iOS/);
  assert.doesNotMatch(result.trace, /allowProvisioningUpdates/);
});
test('iOS build fails before compilation when no simulator is available', () => {
  const result = run({empty:true});
  assert.equal(result.status, 1);
  assert.equal(result.trace, '');
});
test('explicit simulator UDID is honored, malformed UDID and unknown flags fail closed', () => {
  const selected = run({udid:'33333333-3333-3333-3333-333333333333'});
  assert.equal(selected.status,0);
  assert.match(selected.trace,/id=33333333-3333-3333-3333-333333333333/);
  assert.equal(run({udid:'invalid'}).status,1);
  assert.equal(run({args:['--publish']}).status,2);
});
