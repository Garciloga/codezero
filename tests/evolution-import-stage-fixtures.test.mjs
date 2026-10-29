import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../scripts/evolution-import-stage-disposable-check.mjs',import.meta.url),'utf8');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

test('every hardcoded UUID fixture has exactly 36 characters',()=>{
  const literals=[...source.matchAll(/'([0-9a-f-]{20,50})'/gi)]
    .map(match=>match[1]);
  assert.ok(literals.length>=12,'expected known fixture IDs and action IDs');
  for(const [index,uuid] of literals.entries())
    assert.match(uuid,UUID,'fixture '+index+' must be a valid PostgreSQL uuid: '+uuid);
});
test('every SQL request validates UUIDs BEFORE reaching psql',()=>{
  assert.match(source,/function uuid\(value,label\)/);
  for(const marker of [
    "uuid(action,'action')",
    "uuid(batch,'batch')",
    "uuid(actor,'actor')",
    "uuid(ORG,'org')",
  ])assert.ok(source.includes(marker),'missing UUID validation '+marker);
  assert.match(source,/INVALID_FIXTURE_UUID/);
});
test('the three action identifiers which previously caused 22P02 are valid',()=>{
  const m=[...source.matchAll(/'([d]{8}-[d]{4}-4[d]{3}-8[d]{3}-[d]{11}[abc])'/g)];
  assert.equal(m.length,3,'approve/stage test action IDs must be present');
  for(const x of m)assert.match(x[1],UUID);
});
