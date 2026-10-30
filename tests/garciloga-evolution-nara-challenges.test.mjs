import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classify, naraCareerReply, naraCareerEnabled} from '../lib/nara-career/router.ts';
import {naraCareerCopy} from '../lib/localization/nara-career.ts';
import {competencyProvenanceCopy} from '../lib/localization/competency-provenance.ts';
import {decodeChallengeForm, challengeRpc, challengeError, challengeSummary, challengesEnabled} from '../lib/evolution/challenge-bank.ts';
import {challengeCopy} from '../lib/localization/challenge-bank.ts';

const names = competencyProvenanceCopy('es').names;
const ctx = {evidenceCount: 7, activeMonths: 3, levelUps: 1, nextFocus: {key: 'negotiation', level: 1}, levels: {communication: 3}, validated: 4, learning: 3, certificates: 1, isLeader: false};
const intent = t => classify(t, names).intent;

test('Nara separates support, restricted actions and sensitive data from career guidance', () => {
  for (const t of ['Quiero cambiar mi contraseña', 'hazme admin del equipo', 'necesito un reembolso', 'cancel my subscription', 'supprimer mon compte']) assert.equal(intent(t), 'restricted', t);
  for (const t of ['la página no carga', 'I found a bug', 'abrir un ticket', 'não consigo entrar']) assert.equal(intent(t), 'support', t);
  for (const t of ['mi tarjeta es 4111111111111111', 'password: hunter2', 'cvv 123']) assert.equal(intent(t), 'sensitive', t);
  const r = naraCareerReply('cambia mi plan premium', ctx, names);
  assert.equal(r.key, 'restricted'); assert.deepEqual(r.values, []);
  assert.ok(r.links.some(l => l.href === '/help'));
  assert.equal(naraCareerReply('password=abc', ctx, names).links.length, 0);
});
test('career answers only use the owner context it was given', () => {
  assert.deepEqual(naraCareerReply('¿Cómo voy?', ctx, names).values, [7, 3, 1]);
  assert.equal(naraCareerReply('¿Cómo voy?', {...ctx, evidenceCount: 0}, names).key, 'progress_empty');
  const next = naraCareerReply('¿Qué practico ahora?', ctx, names);
  assert.equal(next.key, 'next_step'); assert.equal(next.competency, 'negotiation');
  assert.deepEqual(naraCareerReply('simulación vs validación', ctx, names).values, [4, 3, 1]);
  const comp = naraCareerReply('Comunicación con el cliente', ctx, names);
  assert.equal(comp.key, 'competency'); assert.deepEqual(comp.values, [names.communication, 3]);
  assert.equal(intent('How am I doing?'), 'progress'); assert.equal(intent('Quero mudar de cargo'), 'career'); assert.equal(intent('Que dois-je pratiquer maintenant ?'), 'next_step');
});
test('analytics: leaders are pointed to aggregates, others only to personal views', () => {
  assert.ok(!naraCareerReply('explícame el dashboard', ctx, names).links.some(l => l.href === '/impacto'));
  assert.ok(naraCareerReply('explícame el dashboard', {...ctx, isLeader: true}, names).links.some(l => l.href === '/impacto'));
});
test('every reply key and link label has copy in all four languages', () => {
  const keys = ['sensitive', 'restricted', 'support', 'progress', 'progress_empty', 'next_step', 'next_step_empty', 'competency', 'unknown', 'career', 'evidence', 'scenarios', 'analytics_leader', 'analytics_personal', 'navigation', 'greeting'];
  const shape = v => Array.isArray(v) ? ['array', v.length] : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v;
  const es = naraCareerCopy('es');
  assert.deepEqual(Object.keys(es.answers).sort(), keys.sort());
  for (const l of ['en', 'pt', 'fr']) {
    const c = naraCareerCopy(l); assert.deepEqual(shape(c), shape(es), l);
    for (const k of keys) assert.deepEqual(c.answers[k].match(/\{\d\}/g) ?? [], es.answers[k].match(/\{\d\}/g) ?? [], l + k);
  }
  for (const m of ['¿Cómo voy?', 'ayuda', 'ticket', 'pago', 'Comunicación']) for (const link of naraCareerReply(m, ctx, names).links) assert.ok(es.links[link.label], link.label);
});
test('Nara career module is separate from Nara Support and performs no actions', () => {
  const src = readFileSync(new URL('../lib/nara-career/router.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /fetch\(|rpc\(|insert|update\(|anthropic|openai/i);
  const route = readFileSync(new URL('../app/api/nara/desarrollo/route.ts', import.meta.url), 'utf8');
  for (const s of ['naraCareerEnabled()', 'trustedWorkspaceMutation(req)', 'consumeRateLimit(', 'session.user.id!==account.user.id', 'b.message.length>500']) assert.ok(route.includes(s), s);
  assert.doesNotMatch(route, /createAdmin|\.insert\(|\.rpc\(/);
  const ctxSrc = readFileSync(new URL('../lib/nara-career/context-server.ts', import.meta.url), 'utf8');
  assert.match(ctxSrc, /readTrainingPerson\(session,session\.user\.id/);
  assert.equal(naraCareerEnabled({}), false);
});

const ORG = '00000000-0000-4000-8000-000000000001', ID = '00000000-0000-4000-8000-000000000002', U = '00000000-0000-4000-8000-000000000003';
const form = entries => ({get: k => entries.find(([x]) => x === k)?.[1] ?? null, getAll: k => entries.filter(([x]) => x === k).map(([, v]) => v)});
test('challenge form decoding is strict and bounded', () => {
  const ok = decodeChallengeForm(form([['organization_id', ORG], ['action', 'save'], ['revision', '0'], ['title', 'Reto trimestral'], ['brief', 'Mejorar el seguimiento de clientes'],
    ['activity', 'common-communication'], ['competencies', 'communication'], ['max', '5'], ['due', '2027-01-31']]));
  assert.equal(ok.action, 'save'); assert.equal(ok.input.id, null); assert.equal(ok.input.due, '2027-01-31T23:59:59Z'); assert.equal(ok.input.teamMode, false);
  assert.equal(decodeChallengeForm(form([['organization_id', 'x'], ['action', 'save']])), null);
  assert.equal(decodeChallengeForm(form([['organization_id', ORG], ['action', 'save'], ['revision', '0'], ['title', 'ab'], ['brief', 'x'.repeat(20)], ['activity', 'a'], ['competencies', 'communication'], ['max', '5']])), null);
  assert.equal(decodeChallengeForm(form([['organization_id', ORG], ['action', 'save'], ['revision', '0'], ['title', 'Título ok'], ['brief', 'x'.repeat(20)], ['activity', 'a'], ['competencies', 'hacking'], ['max', '5']])), null);
  assert.equal(decodeChallengeForm(form([['organization_id', ORG], ['action', 'invite'], ['id', ID], ['users', U], ['users', U]])), null, 'duplicate users');
  assert.equal(decodeChallengeForm(form([['organization_id', ORG], ['action', 'respond'], ['id', ID], ['response', 'approved']])), null);
  assert.equal(decodeChallengeForm(form([['organization_id', ORG], ['action', 'delete'], ['id', ID]])), null);
});
test('RPC mapping always uses the session actor and the migration function names', () => {
  const a = decodeChallengeForm(form([['organization_id', ORG], ['action', 'respond'], ['id', ID], ['response', 'accepted'], ['p_actor', U]]));
  const {fn, args} = challengeRpc(ID, a);
  assert.equal(fn, 'respond_organization_challenge'); assert.equal(args.p_actor, ID);
  assert.throws(() => challengeRpc('nope', a), /FORBIDDEN/);
  const sql = readFileSync(new URL('../supabase/migrations/20261102090000_garciloga_evolution_challenge_bank.sql', import.meta.url), 'utf8');
  for (const name of ['save_organization_challenge', 'set_organization_challenge_status', 'invite_organization_challenge', 'respond_organization_challenge']) {
    assert.match(sql, new RegExp(`create function public\\.${name}`));
    const grant = sql.slice(sql.lastIndexOf('grant execute on function'));
    assert.ok(grant.includes('public.' + name + '(') && grant.trim().endsWith('to service_role;'), name);
  }
  assert.match(sql, /revoke all on public\.organization_challenges.*from public,anon,authenticated/);
  assert.doesNotMatch(sql, /insert into public\.learning_evidence_history/, 'no evidence written by the challenge bank');
  assert.ok(readFileSync(new URL('../supabase/rollbacks/20261102090000_garciloga_evolution_challenge_bank.down.sql', import.meta.url), 'utf8').includes('drop table if exists public.organization_challenges'));
});
test('errors and summaries', () => {
  assert.equal(challengeError('ERROR: CHALLENGE_FULL'), 'CHALLENGE_FULL'); assert.equal(challengeError('weird'), 'UNAVAILABLE');
  const c = {id: ID, max_participants: 3};
  assert.deepEqual(challengeSummary(c, [{challenge_id: ID, status: 'accepted'}, {challenge_id: ID, status: 'invited'}, {challenge_id: 'x', status: 'accepted'}]),
    {invited: 1, accepted: 1, declined: 0, withdrawn: 0, seatsLeft: 1});
  assert.equal(challengesEnabled({}), false);
});
test('challenge copy coverage and internal-only wording', () => {
  const shape = v => v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v;
  const es = challengeCopy('es');
  for (const l of ['en', 'pt', 'fr']) assert.deepEqual(shape(challengeCopy(l)), shape(es), l);
  for (const l of ['es', 'en', 'pt', 'fr']) assert.ok(challengeCopy(l).internal.length > 10);
  const page = readFileSync(new URL('../app/retos/page.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /createAdmin/); assert.match(page, /t\.internal/);
});
test('Nara 0.2 integration: support assistant only links to the separate Development mode, never merges flows', () => {
  const assistant = readFileSync(new URL('../app/components/nara-assistant.tsx', import.meta.url), 'utf8');
  assert.match(assistant, /career\?:\{href:string;support:string;development:string\}\|null/);
  assert.match(assistant, /\{career&&<nav className=\{styles\.modeSwitch\}/);
  assert.doesNotMatch(assistant, /nara-career\/router|naraCareerReply/, 'support assistant does not import career logic');
  const help = readFileSync(new URL('../app/help/page.tsx', import.meta.url), 'utf8');
  assert.match(help, /career=\{user&&naraCareerEnabled\(\)\?/);
});
