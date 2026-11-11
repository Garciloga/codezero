import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdtempSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import ts from 'typescript';
import {toTeamPeople} from '../lib/home-team-people.ts';
import {homePeopleFixture} from '../tests/helpers/home-team-people-fixture.mjs';
import {loadTs} from '../tests/helpers/load-typescript.mjs';
if (!process.env.GARCILOGA_HOME_BASELINE_ROOT) throw Error('GARCILOGA_HOME_BASELINE_ROOT is required');
const source = ts.createSourceFile('page.tsx', readFileSync(join(process.env.GARCILOGA_HOME_BASELINE_ROOT, 'app/inicio/page.tsx'), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declaration = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'toTeamPeople');
if (!declaration) throw Error('Baseline has no private toTeamPeople function');
const directory = mkdtempSync(join(tmpdir(), 'garciloga-home-mapper-'));
try {
  const file = join(directory, 'baseline.ts');
  writeFileSync(file, ts.createPrinter().printNode(ts.EmitHint.Unspecified, declaration, source) + '\nexport {toTeamPeople};\n');
  const old = loadTs(file).toTeamPeople;
  const before = homePeopleFixture(), after = homePeopleFixture();
  assert.deepEqual(toTeamPeople(after.people, after.insight), old(before.people, before.insight));
  assert.equal(before.inspections(), 1001000); assert.equal(after.inspections(), 1000);
  console.log(JSON.stringify({people: 1000, rows: 1000, beforeRowIdInspections: before.inspections(), afterRowIdInspections: after.inspections(),
    sameOutput: true, scope: 'actual baseline mapper extracted by TS AST; instrumented property reads, not latency or browser work'}));
} finally {rmSync(directory, {recursive: true, force: true});}
