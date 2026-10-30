import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {conversationView} from '../lib/prisma-conversation/model.ts';
import {RENEWAL_AT_RISK} from '../lib/prisma-conversation/catalog.ts';
import {attemptSummary, decodeAttemptRequest, conversationSaveEnabled} from '../lib/prisma-conversation/attempts.ts';
import {shareSnapshot, parseSnapshot, parseShare, evolutionShareEnabled} from '../lib/evolution/share-card.ts';
import {monthlyEvolution} from '../lib/evolution/monthly-evolution.ts';
import {competencyEvolution} from '../lib/detroid/competency-evolution.ts';
import {decodeChallengeForm, challengeRpc, deliveryState} from '../lib/evolution/challenge-bank.ts';
import {challengeCopy} from '../lib/localization/challenge-bank.ts';
import {prismaConversationCopy} from '../lib/localization/prisma-conversation.ts';

const cmd = (node, choice, i) => ({requestId: 'r' + i, node, choice, reason: 'Razonamiento suficiente', confidence: 60, assistance: 'guided'});
test('F1: saved results are derived from the canonical replay, not from the client', () => {
  const commands = [cmd('open', 'blame_ops', 1), cmd('defensive', 'insist', 2)];
  const s = attemptSummary(conversationView(RENEWAL_AT_RISK, commands, 'es', 'guided'));
  assert.equal(s.finished, true); assert.equal(s.positive, 0); assert.ok(s.negative >= 3);
  assert.deepEqual(attemptSummary(conversationView(RENEWAL_AT_RISK, [], 'es', 'guided')), {finished: false, metrics: RENEWAL_AT_RISK.initial, positive: 0, negative: 0});
  const route = readFileSync(new URL('../app/api/prisma/conversation/attempts/route.ts', import.meta.url), 'utf8');
  assert.match(route, /attemptSummary\(conversationView\(conversation,r\.commands/);
  assert.match(route, /\.eq\('user_id',session\.actor\.id\)/);
  assert.doesNotMatch(route, /p_metrics:r\.|p_finished:r\./, 'never trusts client results');
});
test('F1: request decoding is strict', () => {
  assert.equal(decodeAttemptRequest({action: 'save', conversation: 'c', difficulty: 'hard', commands: []}), null);
  assert.equal(decodeAttemptRequest({action: 'save', conversation: 'c', difficulty: 'guided', commands: new Array(41).fill({})}), null);
  assert.equal(decodeAttemptRequest({action: 'save', attemptId: 'nope', conversation: 'c', difficulty: 'guided', commands: []}), null);
  assert.equal(decodeAttemptRequest({action: 'delete', attemptId: '00000000-0000-4000-8000-000000000001'}).action, 'delete');
  assert.equal(decodeAttemptRequest({action: 'save', conversation: 'c', difficulty: 'guided', commands: []}).revision, 0);
  assert.equal(conversationSaveEnabled({}), false);
});
const USER = '00000000-0000-4000-8000-000000000001';
const ev = (i, at, k) => ({id: 'e' + i, user_id: USER, organization_id: null, activity_key: 'a' + i, independent_key: 'k' + i, kind: 'project', competency_scores: {[k]: 3},
  assistance: 'independent', review_source: 'manager', observed_at: at, critical_errors: [], feedback: 'privado'});
test('F6: share snapshot carries counts only — no evidence, feedback, ids or organization', () => {
  const evidence = [ev(1, '2026-09-02T00:00:00Z', 'communication'), ev(2, '2026-09-10T00:00:00Z', 'communication'), ev(3, '2026-09-20T00:00:00Z', 'communication')];
  const m = monthlyEvolution(competencyEvolution({scope: {userId: USER, organizationId: null}, evidence, profile: null, fromMonth: '2026-08', toMonth: '2026-10', now: new Date('2026-10-15T00:00:00Z')}), evidence);
  const s = shareSnapshot(m);
  assert.deepEqual(Object.keys(s).sort(), ['activeMonths', 'competencies', 'evidence', 'from', 'levelUps', 'to', 'v']);
  assert.equal(s.evidence, 3);
  const json = JSON.stringify(s);
  for (const leak of [USER, 'privado', 'e1', 'a1']) assert.ok(!json.includes(leak), leak);
  assert.deepEqual(parseSnapshot(s), s);
  assert.equal(parseSnapshot({...s, evidence: -1}), null);
  assert.deepEqual(parseSnapshot({...s, competencies: ['communication', '<x>']}).competencies, ['communication']);
  assert.deepEqual(parseShare({state: 'revoked', snapshot: s, holder: 'X'}), {state: 'revoked', snapshot: null, holder: null, expires_at: null});
  assert.equal(evolutionShareEnabled({}), false);
  const route = readFileSync(new URL('../app/api/evolucion/compartir/route.ts', import.meta.url), 'utf8');
  assert.match(route, /shareSnapshot\(monthlyEvolution\(/); assert.match(route, /p_show_name:f\.get\('show_name'\)==='on'/);
});
const ORG = '00000000-0000-4000-8000-0000000000a1', ID = '00000000-0000-4000-8000-0000000000b1', U = '00000000-0000-4000-8000-0000000000c1';
const form = entries => ({get: k => entries.find(([x]) => x === k)?.[1] ?? null, getAll: k => entries.filter(([x]) => x === k).map(([, v]) => v)});
test('F10: recognitions from a closed list; delivery tracking from the practice pipeline', () => {
  const a = decodeChallengeForm(form([['organization_id', ORG], ['action', 'recognize'], ['id', ID], ['user', U], ['recognition', 'collaboration']]));
  assert.deepEqual(challengeRpc(USER, a), {fn: 'recognize_organization_challenge', args: {p_actor: USER, p_org: ORG, p_id: ID, p_user: U, p_recognition: 'collaboration'}});
  assert.equal(decodeChallengeForm(form([['organization_id', ORG], ['action', 'recognize'], ['id', ID], ['user', U], ['recognition', 'mvp']])), null);
  assert.equal(deliveryState(U, 'p1', [], []), 'not_started');
  assert.equal(deliveryState(U, 'p1', [{user_id: U, activity_key: 'p1'}], []), 'submitted');
  assert.equal(deliveryState(U, 'p1', [{user_id: U, activity_key: 'p1'}], [{user_id: U, activity_key: 'p1', review_source: 'self'}]), 'submitted');
  assert.equal(deliveryState(U, 'p1', [], [{user_id: U, activity_key: 'p1', review_source: 'manager'}]), 'reviewed');
  assert.equal(deliveryState(U, 'p1', [{user_id: 'other', activity_key: 'p1'}], []), 'not_started');
});
test('copy coverage for the new keys', () => {
  const shape = v => v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v;
  for (const fn of [challengeCopy, prismaConversationCopy]) { const es = fn('es'); for (const l of ['en', 'pt', 'fr']) assert.deepEqual(shape(fn(l)), shape(es), l); }
});
test('migration: owner-only attempts, opt-in names, recognition gate', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261103130000_garciloga_evolution_followups.sql', import.meta.url), 'utf8');
  assert.match(sql, /create policy conversation_attempt_owner_read .* using\(user_id=\(select auth\.uid\(\)\)\)/);
  assert.match(sql, /HISTORY_REWRITE/); assert.match(sql, /'holder', case when l\.show_holder then m\.display_name end/);
  assert.match(sql, /add column show_holder boolean not null default false/);
  assert.match(sql, /p_actor=p_user then raise exception 'FORBIDDEN'/);
});
