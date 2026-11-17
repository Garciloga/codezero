import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scenarioById, startGame, choose, availableOptions, exportCarry} from '../lib/prisma-engine-v2/index.ts';
import {summarizeTeam} from '../lib/prisma-engine-v2/team.ts';
import {actionsOf} from '../lib/prisma-engine-v2/analysis.ts';

const play = (id, config, carry, pick = o => o[0]) => {
  const s = scenarioById(id);
  let st = startGame(s, config, carry);
  while (!st.finished) st = choose(s, st, pick(availableOptions(s, st)).id, {events: false});
  return {s, st};
};
const row = (id, owner, scenario, config, st, carryFrom = null, name = 'Ana') => ({id, owner_id: owner, display_name: name, scenario,
  version: scenarioById(scenario).version, config, carry_from: carryFrom, actions: actionsOf(st), finished: true, close: st.close, updated_at: '2026-11-17T10:00:00Z'});
const cfg = seed => ({seed, archetype: 'analitico', industry: 'salud', difficulty: 'senior', situations: true});

test('resume por persona: cierre, punto de no retorno, competencias y contexto, sin acciones crudas', () => {
  const a = play('sop-cola-critica', cfg(1));
  const b = play('am-expansion-bajo-presion', cfg(2), undefined, o => o.at(-1));
  const t = summarizeTeam([row('attempt-aaaa1', 'u1', 'sop-cola-critica', cfg(1), a.st),
    row('attempt-bbbb2', 'u2', 'am-expansion-bajo-presion', cfg(2), b.st, null, 'Luis')], []);
  assert.equal(t.total, 2); assert.equal(t.members.length, 2);
  const ana = t.members.find(m => m.name === 'Ana').results[0];
  assert.equal(ana.closeTitle, a.s.closes.find(c => c.id === a.st.close).title.es);
  assert.equal(ana.position, 'Support Specialist');
  assert.ok(ana.noReturn && ana.competencies.length);
  assert.equal(ana.industry, 'Salud');
  assert.ok(!JSON.stringify(t).includes('"actions"'));
  assert.equal(t.evidenceClass, 'simulation');
  assert.ok(t.competencies.every(c => c.people >= 1));
});

test('no confía en el cierre guardado: lo reconstruye con el motor', () => {
  const a = play('sop-cola-critica', cfg(1));
  const r = {...row('attempt-cccc3', 'u1', 'sop-cola-critica', cfg(1), a.st), close: 'referencia-falsa'};
  const t = summarizeTeam([r], []);
  assert.equal(t.members[0].results[0].closeTitle, a.s.closes.find(c => c.id === a.st.close).title.es);
});

test('simulaciones encadenadas: usa la cadena del mismo dueño y omite si falta o es de otra persona', () => {
  const first = play('cs-onboarding-descarrilado', cfg(4));
  const carry = exportCarry(first.s, first.st);
  const second = play('cs-renovacion-en-riesgo', cfg(5), carry);
  const parent = row('attempt-parent', 'u1', 'cs-onboarding-descarrilado', cfg(4), first.st);
  const child = row('attempt-child1', 'u1', 'cs-renovacion-en-riesgo', cfg(5), second.st, 'attempt-parent');
  assert.equal(summarizeTeam([child], [parent]).total, 1);
  assert.equal(summarizeTeam([child], []).skipped, 1);
  assert.equal(summarizeTeam([child], [{...parent, owner_id: 'u2'}]).skipped, 1);
});

test('la migración exige consentimiento, simulación terminada, jerarquía y deja bitácora', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261117120000_prisma_v2_team_shares.sql', import.meta.url), 'utf8');
  for (const must of ['a.finished', 'revoked_at is null', 'last_activated_at', 'organization_access', "('owner','admin','manager','supervisor')",
    'prisma_v2_team_access_audit', 's.owner_id<>p_actor', 'revoke all on codezero_private.prisma_v2_team_shares from public, anon, authenticated'])
    assert.ok(sql.includes(must), must);
  for (const fn of ['prisma_v2_team_share_manage', 'prisma_v2_team_share_status', 'prisma_v2_team_results'])
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\) from public, anon, authenticated`));
});
