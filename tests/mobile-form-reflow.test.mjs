import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');
const clients = read('app/admin/clients/clients.module.css');
const fields = read('app/ui/ui.css');
const page = read('app/admin/clients/page.tsx');

test('Clients search uses a field wrapper, not the nested label for row sizing', () => {
  assert.match(page, /<TextField label="Buscar compañía" name="q"/);
  assert.doesNotMatch(clients, /\.page > form label\s*\{/);
  assert.match(clients, /\.page > form > label\s*\{/);
  assert.match(clients, /input:not\(:global\(\.gui-input\)\)/);
  assert.match(clients, /form:has\(> :global\(\.gui-field\)\)\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) auto/);
  assert.match(clients, /@media \(max-width: 700px\)[\s\S]*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
});
test('Shared field label cannot grow into a 240px vertical flex item', () => {
  const guard = fields.match(/\.gui-field > \.gui-label:not\([^)]*\)\s*\{([^}]+)\}/)?.[1];
  assert.ok(guard);
  assert.match(guard, /flex:\s*0 0 auto !important/);
  assert.match(guard, /min-block-size:\s*0 !important/);
  assert.match(guard, /block-size:\s*auto !important/);
});
