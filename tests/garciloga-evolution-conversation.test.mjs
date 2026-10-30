import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {replay} from '../lib/detroid/engine.ts';
import {compileConversation, conversationView, conversationEnabled, adapterAllowed, DEFAULT_CONVERSATION_BUDGET, nullConversationAdapter} from '../lib/prisma-conversation/model.ts';
import {RENEWAL_AT_RISK, CONVERSATIONS, findConversation} from '../lib/prisma-conversation/catalog.ts';
import {prismaConversationCopy} from '../lib/localization/prisma-conversation.ts';
import {COMPETENCIES} from '../lib/competency-matrix.ts';

let n = 0;
const cmd = (node, choice, extra = {}) => ({requestId: 'r' + (++n), node, choice, reason: 'Razonamiento suficiente', confidence: 60, assistance: 'independent', ...extra});
const C = RENEWAL_AT_RISK;

test('every authored conversation compiles to a valid engine Scenario (DAG, reachable, typed metrics)', () => {
  for (const c of CONVERSATIONS) { const s = compileConversation(c); assert.equal(s.id, c.id); assert.ok(s.nodes.every(x => x.title === x.id)); }
  for (const r of C.turns.flatMap(t => t.replies)) for (const k of Object.keys(r.signals)) assert.ok(Object.hasOwn(COMPETENCIES, k), k);
});
test('view equals canonical engine replay: metrics, delayed effects, terminal state', () => {
  const commands = [cmd('open', 'discount_now'), cmd('discount', 'reset_to_plan'), cmd('plan', 'checkins')];
  const v = conversationView(C, commands, 'es', 'standard');
  const s = replay(compileConversation(C), commands);
  assert.deepEqual(v.metrics, s.metrics);
  assert.equal(v.finished, true);
  assert.equal(v.history[2].delayed.length, 1, 'discount precedent surfaces at close');
  assert.equal(v.history[2].changes.budget, -10);
  assert.equal(v.evidenceClass, 'simulation');
});
test('narrative memory: later lines remember earlier choices of this attempt only', () => {
  const a = conversationView(C, [cmd('open', 'discount_now'), cmd('discount', 'reset_to_plan')], 'en', 'standard');
  assert.match(a.current.line, /already gave me a discount/);
  const b = conversationView(C, [cmd('open', 'ask_impact'), cmd('probe', 'plan_dates')], 'en', 'standard');
  assert.equal(b.current.line, C.turns.find(t => t.id === 'plan').line.en);
});
test('spoiler-safe: active view exposes no deltas, future nodes, signals or feedback', () => {
  const v = conversationView(C, [], 'es', 'guided');
  const json = JSON.stringify(v.current);
  for (const leak of ['delta', 'next', 'signals', 'feedback', 'later', 'probe', 'discount"']) assert.ok(!json.includes(leak), leak);
  assert.equal(v.evaluation, null);
  assert.ok(v.current.hint);
  assert.equal(conversationView(C, [], 'es', 'standard').current.hint, null);
});
test('explainable evaluation cites the decisions that support each finding', () => {
  const v = conversationView(C, [cmd('open', 'blame_ops'), cmd('defensive', 'insist')], 'pt', 'standard');
  assert.equal(v.finished, true);
  const comm = v.evaluation.findings.find(f => f.key === 'communication');
  assert.deepEqual(comm.negative, [1, 2]);
  assert.equal(v.evaluation.feedback.length, 2);
});
test('engine rules hold: stale, invalid and short-reason commands are rejected', () => {
  assert.throws(() => conversationView(C, [cmd('probe', 'plan_dates')], 'es', 'standard'), /STALE_DECISION/);
  assert.throws(() => conversationView(C, [cmd('open', 'nope')], 'es', 'standard'), /INVALID_TRANSITION/);
  assert.throws(() => conversationView(C, [cmd('open', 'ask_impact', {reason: 'corto'})], 'es', 'standard'));
  assert.throws(() => conversationView(C, [], 'de', 'standard'), /INVALID_CONVERSATION_REQUEST/);
});
test('authoring errors fail closed', () => {
  const bad = structuredClone(C); bad.turns[0].speaker = 'ghost';
  assert.throws(() => compileConversation(bad), /INVALID_CONVERSATION_SPEAKER/);
  const loop = structuredClone(C); loop.turns.find(t => t.id === 'plan').replies[0].next = 'open';
  assert.throws(() => compileConversation(loop), /SCENARIO_CYCLE/);
  const missing = structuredClone(C); delete missing.turns[0].line.fr;
  assert.throws(() => compileConversation(missing), /INVALID_CONVERSATION_TEXT/);
});
test('model adapter is off by default: zero budget, null adapter, no external calls', async () => {
  assert.equal(adapterAllowed(DEFAULT_CONVERSATION_BUDGET, {calls: 0, spentUsd: 0}, 'hola'), false);
  assert.equal(adapterAllowed({maxCallsPerAttempt: 2, maxInputChars: 100, monthlyCostCapUsd: 5}, {calls: 2, spentUsd: 0}, 'x'), false);
  assert.deepEqual(await nullConversationAdapter.proposeReply({conversation: C.id, turn: 'open', freeText: 'x', allowed: []}), {replyId: null});
  const src = readFileSync(new URL('../lib/prisma-conversation/model.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /fetch\(|anthropic|openai/i);
  assert.equal(conversationEnabled({}), false);
  assert.equal(findConversation('__proto__'), null);
});
test('translation coverage for conversation UI copy', () => {
  const shape = v => v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v;
  const es = prismaConversationCopy('es');
  for (const l of ['en', 'pt', 'fr']) {
    const c = prismaConversationCopy(l);
    assert.deepEqual(shape(c), shape(es), l);
    const walk = (v, p) => typeof v === 'string' ? assert.ok(v.trim() && !/\bbeta\b/i.test(v), l + p) : Object.entries(v).forEach(([k, x]) => walk(x, p + '.' + k));
    walk(c, '');
  }
});
test('API replays server-side, is flag-gated, origin-checked, rate-limited and never persists', () => {
  const src = readFileSync(new URL('../app/api/prisma/conversation/route.ts', import.meta.url), 'utf8');
  for (const s of ['conversationEnabled()', 'trustedWorkspaceMutation(req)', 'consumeRateLimit(', 'personalDetroidSession()', 'boundedJson(req', 'conversationView(']) assert.ok(src.includes(s), s);
  assert.doesNotMatch(src, /createAdmin|\.from\(|\.rpc\(|\.insert\(/);
});
import {PEER_HANDOFF, EXECUTIVE_PITCH} from '../lib/prisma-conversation/catalog.ts';
test('new content: peer handoff — hidden mistakes surface later and the client remembers', () => {
  const v = conversationView(PEER_HANDOFF, [cmd('open', 'ask_handoff'), cmd('probe', 'hide_it'), cmd('client', 'clear_steps')], 'fr', 'standard');
  assert.equal(v.finished, true);
  assert.equal(v.history[2].delayed.length, 1, 'hidden discount surfaces at close');
  assert.match(v.history[2].line, /remise/);
  const rushed = conversationView(PEER_HANDOFF, [cmd('open', 'just_take'), cmd('rush', 'go_anyway')], 'en', 'guided');
  assert.match(rushed.current.line, /notes/);
  assert.equal(rushed.history[1].delayed.length, 1, 'missing context surfaces with the client');
  const cast = new Set(conversationView(PEER_HANDOFF, [cmd('open', 'refuse')], 'pt', 'standard').history.map(h => h.speaker.role));
  assert.ok(cast.has('peer'));
});
test('new content: executive pitch — terminal line reflects the path and evaluation cites decisions', () => {
  const good = conversationView(EXECUTIVE_PITCH, [cmd('open', 'lead_with_data'), cmd('impact', 'pilot')], 'es', 'guided');
  assert.equal(good.finished, true); assert.match(good.current.line, /Aprobado el piloto/);
  assert.deepEqual(good.evaluation.findings.find(f => f.key === 'data').positive, [1, 2]);
  const bad = conversationView(EXECUTIVE_PITCH, [cmd('open', 'technical_detail'), cmd('lost', 'recover'), cmd('impact', 'overpromise')], 'en', 'standard');
  assert.match(bad.current.line, /plan with risks/); assert.equal(bad.history[2].delayed.length, 1);
  assert.equal(bad.history[2].changes.trust, -10);
});
test('every conversation has every reachable path ending in a terminal turn', () => {
  for (const c of CONVERSATIONS) {
    const walk = (cmds) => {
      const v = conversationView(c, cmds, 'es', 'standard');
      if (v.finished) return 1;
      return v.current.replies.reduce((n, r) => n + walk([...cmds, cmd(v.current.turn, r.id)]), 0);
    };
    assert.ok(walk([]) >= 3, c.id);
  }
});
