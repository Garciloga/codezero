/** Enterprise 860 · bloque 14: corre la prueba de concurrencia real solo si hay un PostgreSQL desechable configurado. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

test('real concurrency on disposable PostgreSQL', { skip: !process.env.E860_DATABASE_URL && 'E860_DATABASE_URL no configurada', timeout: 300_000 }, () => {
  const r = spawnSync(process.execPath, ['scripts/enterprise-860-concurrency.mjs'], { encoding: 'utf8', env: process.env });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(JSON.parse(r.stdout).pass, true);
});
