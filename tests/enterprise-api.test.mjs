import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bearerKey, envelope, hashApiKey, newApiKey, requestId, validScopes } from '../lib/expansion/api-contract.mjs';

test('keys: random, hashed, strict bearer format', () => {
  const a = newApiKey(), b = newApiKey();
  assert.notEqual(a.key, b.key); assert.match(a.prefix, /^gk_[a-z0-9]{8}$/); assert.equal(a.hash, hashApiKey(a.key)); assert.match(a.hash, /^[0-9a-f]{64}$/);
  assert.equal(bearerKey('Bearer ' + a.key), a.key);
  for (const bad of [null, '', 'Bearer', 'Basic ' + a.key, 'Bearer x', 'Bearer ' + a.key + ' extra']) assert.equal(bearerKey(bad), null);
});

test('scopes, request ids and envelope', () => {
  assert.deepEqual(validScopes(['assignments.read', 'assignments.read']), ['assignments.read']);
  assert.equal(validScopes(['admin.write']), null); assert.equal(validScopes([]), null);
  assert.equal(requestId('abc'), null); assert.equal(requestId('req-12345678'), 'req-12345678');
  assert.deepEqual(envelope([1], { requestId: 'r' }), { version: 'v1', request_id: 'r', data: [1], next_cursor: null });
});

test('SQL stores only hashes, limits scopes and audits; route is read-only, scoped and off by default', () => {
  const sql = fs.readFileSync('supabase/migrations/20261024190000_enterprise_api_keys.sql', 'utf8');
  assert.match(sql, /key_hash text not null unique check\(key_hash ~ '\^\[0-9a-f\]\{64\}\$'\)/);
  assert.doesNotMatch(sql.replace(/--[^\n]*/g, ''), /\bkey text\b|secret text/);
  assert.match(sql, /scopes <@ array\['progress\.read','assignments\.read'\]/);
  assert.match(sql, /expires_at<=created_at\+interval '366 days'/);
  const route = fs.readFileSync('app/api/v1/assignments/route.ts', 'utf8');
  assert.match(route, /if\(!apiEnabled\(\)\)return new Response\(null,\{status:404\}\)/);
  assert.match(route, /\.eq\('organization_id',row\.organization_id\)/);
  assert.match(route, /scopes\.includes\('assignments\.read'\)/);
  assert.match(route, /\/\^\[0-9a-f-\]\{36\}\\\|\[a-z_\]\+:\\d\+\$\//);
  assert.doesNotMatch(route, /export async function (POST|PUT|PATCH|DELETE)/);
  const create = fs.readFileSync('app/api/teams/api-keys/route.ts', 'utf8');
  assert.match(create, /'Cache-Control':'no-store'/); assert.doesNotMatch(create, /searchParams\.set\('key'/);
});
