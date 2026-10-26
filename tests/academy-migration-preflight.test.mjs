import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { migrationPreflight, VERSIONS } from '../scripts/academy-migration-preflight.mjs';

const sql = 'select 1;\n';
const manifest = () => ({ schemaVersion: 1, sourceCommit: 'a'.repeat(40), migrations: VERSIONS.map(version => ({
  version, path: `supabase/migrations/${version}_learning_ecosystem_360.sql`,
  sha256: createHash('sha256').update(sql).digest('hex'),
})) });
const history = (versions = []) => ({ schemaVersion: 1, versions });
const check = (m = manifest(), h = history(), read = () => sql) => migrationPreflight(m, read, h);

test('every contiguous history prefix yields only its pending suffix', () => {
  for (let n = 0; n <= VERSIONS.length; n++) {
    const result = check(manifest(), history(VERSIONS.slice(0, n).reverse()));
    assert.equal(result.status, 'inventory-consistent');
    assert.deepEqual(result.pending, VERSIONS.slice(n));
    assert.equal(result.databaseVerified, false);
    assert.equal(result.deploymentAuthorized, false);
  }
});
test('missing, malformed, numeric and duplicate histories remain blocked', () => {
  for (const h of [undefined, null, [], {}, history([Number(VERSIONS[0])]), history([VERSIONS[0], VERSIONS[0]])]) {
    assert.equal(migrationPreflight(manifest(), () => sql, h).status, 'blocked');
  }
});
test('history gaps cannot silently become an apply plan', () => {
  for (const versions of [[VERSIONS[1]], [VERSIONS[0], VERSIONS[2]], VERSIONS.slice(1)]) {
    assert.ok(check(manifest(), history(versions)).errors.includes('HISTORY_GAP'));
  }
});
test('unrelated valid migration history does not count as ecosystem evidence', () => {
  const result = check(manifest(), history(['20261024150000', VERSIONS[0]]));
  assert.equal(result.status, 'inventory-consistent');
  assert.deepEqual(result.applied, [VERSIONS[0]]);
});
test('changed bytes and unreadable files block the inventory', () => {
  assert.equal(check(manifest(), history(), () => sql + '--changed').errors.length, 7);
  assert.equal(check(manifest(), history(), () => { throw Error('missing'); }).errors.length, 7);
});
test('missing, reordered or duplicate migration entries fail closed', () => {
  for (const change of [m => m.migrations.pop(), m => m.migrations.reverse(), m => m.migrations[1] = m.migrations[0]]) {
    const m = manifest(); change(m); assert.equal(check(m).status, 'blocked');
  }
});
test('invalid manifests and traversal paths never request unsafe files', () => {
  for (const m of [null, {}, { ...manifest(), schemaVersion: 2 }]) assert.equal(check(m).status, 'blocked');
  const m = manifest(); m.migrations[0].path = '../private';
  const requested = [];
  assert.equal(check(m, history(), p => { requested.push(p); return sql; }).status, 'blocked');
  assert.equal(requested.includes('../private'), false);
});
