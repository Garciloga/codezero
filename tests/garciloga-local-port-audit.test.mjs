import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { auditBindings } from '../scripts/garciloga-local-port-audit.mjs';

const name = 'supabase_kong_codezero-workspace-sandbox';
const container = (ports, n = name) => ({name: n, ports});
const port = (HostIp, HostPort = '54321') => ({HostIp, HostPort});

test('real Windows docker ps wildcard IPv4 and IPv6 mappings fail closed', () => {
  const report = auditBindings([container({'8000/tcp':[port('0.0.0.0'),port('::')]})]);
  assert.equal(report.safe_local_bindings, false);
  assert.deepEqual(report.error_codes, ['DOCKER_PORT_NOT_LOOPBACK']);
  assert.equal(report.published_bindings, 2);
  assert.equal(report.production_approved, false);
  assert.equal(report.e2e_certified, false);
});

test('IPv4 and IPv6 loopback-only bindings pass structural port gate', () => {
  const report = auditBindings([container({'8000/tcp':[port('127.0.0.1'),port('::1')]})]);
  assert.equal(report.safe_local_bindings, true);
  assert.equal(report.published_bindings, 2);
  assert.equal(report.e2e_certified, false);
});

test('private internal-only ports do not count as publicly published', () => {
  const report = auditBindings([container({'9999/tcp':null,'8000/tcp':[port('127.0.0.1')]})]);
  assert.equal(report.safe_local_bindings, true);
  assert.equal(report.published_bindings, 1);
});

test('empty stack, corrupt Docker metadata, and missing ports fail closed', () => {
  assert.deepEqual(auditBindings([]).error_codes,
    ['NO_LOCAL_PORTS_PUBLISHED','NO_LOCAL_STACK_CONTAINERS']);
  assert.ok(auditBindings([container(null)]).error_codes.includes('DOCKER_METADATA_INVALID'));
  assert.ok(auditBindings([container({})]).error_codes.includes('NO_LOCAL_PORTS_PUBLISHED'));
  assert.ok(auditBindings([container({'8000/tcp':[port('192.168.1.1')]})])
    .error_codes.includes('DOCKER_PORT_NOT_LOOPBACK'));
  assert.ok(auditBindings([container({'8000/tcp':[port('localhost')]})])
    .error_codes.includes('DOCKER_PORT_NOT_LOOPBACK'));
});

test('invalid names, port format, malformed bindings and port range are rejected', () => {
  assert.ok(auditBindings([container({'8000/tcp':[port('127.0.0.1')]},'supabase_kong_otherproject')])
    .error_codes.includes('DOCKER_METADATA_INVALID'));
  assert.ok(auditBindings([container({'8000/tcp':[port('127.0.0.1','0')]})])
    .error_codes.includes('DOCKER_PORT_NOT_LOOPBACK'));
  assert.ok(auditBindings([container({'8000/tcp':[]})])
    .error_codes.includes('DOCKER_METADATA_INVALID'));
});

test('CLI without --run never opens Docker or prints secrets', () => {
  const path = fileURLToPath(new URL('../scripts/garciloga-local-port-audit.mjs',import.meta.url));
  const result = (() => {try {execFileSync(process.execPath,[path],{encoding:'utf8'});return null;}
    catch (error) {return {status:error.status, output:error.stdout};}})();
  assert.equal(result.status,2);
  assert.match(result.output,/EXPLICIT_LOCAL_AUDIT_REQUIRED/);
  const source = readFileSync(path,'utf8');
  assert.doesNotMatch(source,/supabase\s+(?:db push|link|db reset)/);
});
