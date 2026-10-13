import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const script = readFileSync(new URL('../scripts/windows/garciloga-local-qa.ps1', import.meta.url), 'utf8');

test('Windows QA creates a missing local network without expected Docker inspect stderr', () => {
  assert.match(script, /docker network ls --format '\{\{\.Name\}\}'/);
  assert.match(script, /\$existingNetworks -notcontains \$network/);
  assert.match(script, /docker network create -o 'com\.docker\.network\.bridge\.host_binding_ipv4=127\.0\.0\.1'/);
  assert.doesNotMatch(script, /docker network inspect \$network 2>\$null/);
});

test('pre-existing Docker networks fail closed unless bridge binding is loopback', () => {
  assert.match(script, /docker network inspect \$network/);
  assert.match(script, /ConvertFrom-Json/);
  assert.match(script, /\$networkDetails\[0\]\.Driver -ne 'bridge'/);
  assert.match(script, /\$networkDetails\[0\]\.Options\.'com\.docker\.network\.bridge\.host_binding_ipv4' -ne '127\.0\.0\.1'/);
  assert.match(script, /NETWORK_LOOPBACK_BINDING_REQUIRED/);
});

test('script still uses only local Supabase and does not unlock migrations or E2E', () => {
  assert.match(script, /supabase start --network-id \$network/);
  const commands = script.split('\n').filter(line => /^\s*&\s*(?:docker|supabase|node)\b/.test(line)).join('\n');
  assert.doesNotMatch(commands, /&\s*supabase\s+(?:link|db push|db pull|db reset)\b/);
  assert.doesNotMatch(script, /stripe (?:live|listen|trigger)/i);
});

test('Windows helper enforces real Docker bindings, stops unsafe stack, and blocks checks/smoke', () => {
  assert.equal((script.match(/node scripts\/garciloga-local-port-audit\.mjs --run/g) || []).length, 3);
  assert.match(script, /UNSAFE_DOCKER_PORT_BINDINGS/);
  assert.match(script, /& supabase stop \| Out-Null/);
  assert.match(script, /STOP_FAILED/);
  assert.match(script, /no inicies Next\.js/);
});
