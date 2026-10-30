import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {eligibleCompetencies, toVerifiedFacts, newShareToken, tokenHash, pgBytea, decodeProofForm, proofRpc, proofError, parseVerification, skillproofLinksEnabled} from '../lib/evolution/skillproof/proofs.ts';
import {aggregateLearningImpact} from '../lib/evolution/skillproof/learning-impact.ts';
import {impactCenter, MIN_GROUP} from '../lib/evolution/impact-center.ts';
import {skillproofCopy} from '../lib/localization/skillproof.ts';
import {impactCopy} from '../lib/localization/impact-center.ts';
import {COMPETENCIES} from '../lib/competency-matrix.ts';

const ORG = '00000000-0000-4000-8000-0000000000a1', ME = '00000000-0000-4000-8000-000000000003', R1 = '00000000-0000-4000-8000-000000000001', R2 = '00000000-0000-4000-8000-000000000002';
let n = 0;
const ev = (extra = {}) => ({id: '00000000-0000-4000-8000-0000000002' + String(++n).padStart(2, '0'), user_id: ME, organization_id: ORG, activity_key: 'a', independent_key: 'case-' + n,
  kind: 'project', competency_scores: {negotiation: 3}, assistance: 'independent', review_source: 'manager', reviewed_by: R1, observed_at: '2026-09-01T10:00:00.000Z', critical_errors: [], ...extra});

test('eligibility mirrors the SQL rule: >=2 validated, independent cases reviewed by someone else', () => {
  const a = ev(), b = ev({reviewed_by: R2});
  assert.deepEqual(eligibleCompetencies([a, b], ME, ORG).map(e => e.key), ['negotiation']);
  assert.deepEqual(eligibleCompetencies([a, ev({independent_key: a.independent_key})], ME, ORG), [], 'same case twice');
  assert.deepEqual(eligibleCompetencies([a, ev({review_source: 'self'})], ME, ORG), [], 'self review');
  assert.deepEqual(eligibleCompetencies([a, ev({critical_errors: ['x']})], ME, ORG), [], 'critical error');
  assert.deepEqual(eligibleCompetencies([a, ev({reviewed_by: ME})], ME, ORG), [], 'reviewed by subject');
  assert.deepEqual(eligibleCompetencies([a, ev({organization_id: R2})], ME, ORG), [], 'other org');
  assert.equal(toVerifiedFacts([a], 'negotiation')[0].verifiedAt, '2026-09-01T10:00:00Z');
});
test('share tokens: 256-bit, only the SHA-256 is stored, strict format', () => {
  const {token, hash} = newShareToken();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/); assert.equal(hash.length, 32);
  assert.deepEqual(tokenHash(token), hash);
  assert.notEqual(newShareToken().token, token);
  for (const bad of ['', 'x', token + 'A', token.slice(0, 42) + '!', null]) assert.equal(tokenHash(bad), null);
  assert.match(pgBytea(hash), /^\\x[0-9a-f]{64}$/);
});
const form = entries => ({get: k => entries.find(([x]) => x === k)?.[1] ?? null, getAll: k => entries.filter(([x]) => x === k).map(([, v]) => v)});
test('form decoding is strict; the actor always comes from the session', () => {
  const r = decodeProofForm(form([['action', 'request'], ['organization_id', ORG], ['competency', 'negotiation'], ['evidence', R1], ['evidence', R2], ['p_actor', R2]]));
  assert.equal(proofRpc(ME, r).args.p_actor, ME);
  assert.equal(decodeProofForm(form([['action', 'request'], ['organization_id', ORG], ['competency', 'negotiation'], ['evidence', R1]])), null, 'one evidence');
  assert.equal(decodeProofForm(form([['action', 'review'], ['proof_id', R1], ['revision', '1'], ['decision', 'approve'], ['reason', 'Great!']])), null, 'free text reason');
  assert.equal(decodeProofForm(form([['action', 'link'], ['proof_id', R1], ['days', '365']])), null, 'link lifetime');
  const link = decodeProofForm(form([['action', 'link'], ['proof_id', R1], ['days', '30']]));
  assert.throws(() => proofRpc(ME, link), /INVALID_INPUT/);
  assert.equal(proofRpc(ME, link, newShareToken().hash).fn, 'create_skillproof_link');
  assert.equal(proofRpc(ME, link, newShareToken().hash).args.p_show_holder, false, 'name hidden unless chosen');
  assert.equal(decodeProofForm(form([['action', 'link'], ['proof_id', R1], ['days', '30'], ['show_holder', 'on']])).showHolder, true);
  assert.throws(() => proofRpc('x', link), /FORBIDDEN/);
  assert.equal(proofError('ERROR: PROOF_EXISTS'), 'PROOF_EXISTS'); assert.equal(proofError('?'), 'UNAVAILABLE');
});
test('verification parsing never trusts unknown fields', () => {
  assert.deepEqual(parseVerification(null), {state: 'not_found'});
  assert.deepEqual(parseVerification({state: 'hacked'}), {state: 'not_found'});
  const v = parseVerification({state: 'valid', competency: 'negotiation', approved_at: '2026-10-01T00:00:00Z', organization: 'Acme', holder: 'Alice', user_id: ME, evidence_count: 2});
  assert.equal(v.state, 'valid'); assert.ok(!JSON.stringify(v).includes(ME));
  assert.equal(parseVerification({state: 'valid', competency: '<script>'}).competency, undefined);
  assert.equal(skillproofLinksEnabled({}), false);
});
test('ported learning impact (PR #293): k=5 suppression, paired verified only, no ROI', () => {
  const obs = (i, b, f, extra = {}) => ({organizationId: 'o', cohortId: 'c', userId: 'u' + i, baselineScore: b, followupScore: f, baselineVerified: true, followupVerified: true, ...extra});
  assert.equal(aggregateLearningImpact({organizationId: 'o', cohortId: 'c', observations: [1, 2, 3, 4].map(i => obs(i, 50, 60))}).reason, 'SUPPRESSED_SMALL_GROUP');
  const r = aggregateLearningImpact({organizationId: 'o', cohortId: 'c', observations: [...[1, 2, 3, 4, 5].map(i => obs(i, 50, 75)), obs(6, 0, 100, {followupVerified: false})]});
  assert.equal(r.value.pairedParticipants, 5); assert.equal(r.value.differencePercentagePoints, 25); assert.equal(r.value.isFinancialROI, false);
});
test('impact center before/after uses only validated evidence of people in scope', () => {
  const NOW = new Date('2026-10-15T00:00:00Z');
  const KEYS = Object.keys(COMPETENCIES);
  const profile = {position_key: 'agent', version: 1, expected: Object.fromEntries(KEYS.map(k => [k, 1])), weights: Object.fromEntries(KEYS.map(k => [k, 'medium']))};
  const uid = i => '00000000-0000-4000-8000-0000000003' + String(i).padStart(2, '0');
  const people = Array.from({length: 6}, (_, i) => ({user_id: uid(i), group: 'agent', profile}));
  const row = (u, days, score, extra = {}) => ev({user_id: u, organization_id: 'org', competency_scores: {data: score}, observed_at: new Date(NOW.getTime() - days * 86400000).toISOString(), ...extra});
  const evidence = people.flatMap(p => [row(p.user_id, 120, 2), row(p.user_id, 10, 3)]).concat([row(uid(0), 10, 0, {review_source: 'self'})]);
  const v = impactCenter({people, evidence, fromMonth: '2026-10', toMonth: '2026-10', now: NOW});
  assert.deepEqual(v.beforeAfter, {pairedParticipants: 6, baselineMean: 50, followupMean: 75, differencePoints: 25});
  const few = impactCenter({people, evidence: evidence.filter(e => e.user_id === uid(0) || Date.parse(e.observed_at) > NOW - 30 * 86400000), fromMonth: '2026-10', toMonth: '2026-10', now: NOW});
  assert.deepEqual(few.beforeAfter, {suppressed: true});
  assert.deepEqual(impactCenter({people: people.slice(0, MIN_GROUP - 1), evidence, fromMonth: '2026-10', toMonth: '2026-10', now: NOW}).beforeAfter, {suppressed: true});
});
test('translation coverage and class wording', () => {
  const shape = v => v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v;
  for (const fn of [skillproofCopy, impactCopy]) { const es = fn('es'); for (const l of ['en', 'pt', 'fr']) assert.deepEqual(shape(fn(l)), shape(es), l); }
  for (const l of ['es', 'en', 'pt', 'fr']) assert.match(skillproofCopy(l).classes + skillproofCopy(l).verifyDisclaimer, /certif/i);
});
test('verification page and API: hashed token, rate limits, admin client only for the RPC', () => {
  const page = readFileSync(new URL('../app/verificar/[token]/page.tsx', import.meta.url), 'utf8');
  for (const s of ['tokenHash(token)', 'consumeRateLimit(', "rpc('verify_skillproof_link'", "robots:{index:false"]) assert.ok(page.includes(s), s);
  const api = readFileSync(new URL('../app/api/skillproof/route.ts', import.meta.url), 'utf8');
  for (const s of ['skillproofLinksEnabled()', 'trustedWorkspaceMutation(req)', 'consumeRateLimit(', "back.hash='share='"]) assert.ok(api.includes(s), s);
  const sql = readFileSync(new URL('../supabase/migrations/20261102100000_garciloga_evolution_skillproof.sql', import.meta.url), 'utf8');
  assert.match(sql, /token_hash bytea not null unique check\(octet_length\(token_hash\)=32\)/);
  assert.doesNotMatch(sql, /insert into public\.learning_evidence_history|update public\.learning_evidence_history/);
});
