import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { loadTs } from './helpers/load-typescript.mjs';

const root = new URL('..', import.meta.url).pathname;
const read = p => readFileSync(join(root, p), 'utf8');
const walk = dir => readdirSync(join(root, dir)).flatMap(n => {
  const p = join(dir, n); return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
});
const DIRS = ['app/desempeno/externos', 'app/retro', 'app/screening', 'app/consentimiento', 'app/api/screening'];
const files = DIRS.flatMap(walk).filter(f => /\.tsx?$/.test(f));
const i18n = loadTs('lib/people-intelligence/i18n.ts');
const screeningCopy = loadTs('lib/screening/i18n-data.ts').SCREENING_TRANSLATIONS;
// Screening uses st(): its own dictionary first, then the shared people dictionary.
const complete = Object.entries(screeningCopy).filter(([, copy]) => copy.en && copy.pt && copy.fr).map(([key]) => key);
const keys = new Set([...i18n.PEOPLE_TEXT_KEYS, ...complete]);

test('every user-facing string on the new screens has en/pt/fr copy', () => {
  const missing = [];
  const labels = read('lib/screening/labels.ts');
  for (const m of labels.matchAll(/: "([^"]+)"/g)) if (!keys.has(m[1])) missing.push('labels: ' + m[1]);
  for (const f of files) {
    const src = read(f);
    for (const m of src.matchAll(/\bt\("([^"]+)"\)/g)) if (!keys.has(m[1])) missing.push(f + ': ' + m[1]);
    for (const m of src.matchAll(/error: "([^"]+)"/g)) if (!/^[A-Z_]+$/.test(m[1]) && !keys.has(m[1])) missing.push(f + ': ' + m[1]);
    for (const m of src.matchAll(/run\("[a-z]+", "[a-z]+", "([^"]+)"\)/g)) if (!keys.has(m[1])) missing.push(f + ': ' + m[1]);
  }
  for (const m of read('app/retro/[token]/feedback-form.tsx').matchAll(/\["[a-z]+", "([^"]+)"\]/g)) if (!keys.has(m[1])) missing.push('questions: ' + m[1]);
  for (const m of read('app/desempeno/externos/actions.ts').matchAll(/: "([A-ZÁÉÍÓÚ¿¡][^"]+)"/g)) if (!keys.has(m[1])) missing.push('perf actions: ' + m[1]);
  for (const m of read('app/screening/actions.ts').matchAll(/: "([A-ZÁÉÍÓÚ¿¡][^"]+)"/g)) if (!keys.has(m[1])) missing.push('screening actions: ' + m[1]);
  for (const m of read('app/screening/[caseId]/evidence-upload.tsx').matchAll(/SCREENING_[A-Z_]+: "([^"]+)"/g)) if (!keys.has(m[1])) missing.push('evidence errors: ' + m[1]);
  assert.deepEqual(missing, []);
  for (const loc of ['en', 'pt', 'fr']) assert.notEqual(i18n.peopleText(loc, 'Retroalimentación externa'), 'Retroalimentación externa');
});

// Pages under app/screening inherit the flag from app/screening/layout.tsx (asserted below); actions never do.
const screeningPageWithoutOwnCheck = f => f.startsWith('app/screening/') && f.endsWith('/page.tsx');

test('every new page and action is behind its release flag (off by default)', () => {
  for (const f of files.filter(f => /\/(page|actions|layout)\.tsx?$/.test(f))) {
    const src = read(f);
    const gated = /externalFeedbackEnabled\(\)|screeningEnabled\(\)/.test(src) || f.startsWith('app/screening/[caseId]/page') || f === 'app/screening/page.tsx';
    assert.ok(gated || screeningPageWithoutOwnCheck(f), f + ' must check its feature flag');
  }
  // Screening detail/list pages are gated by app/screening/layout.tsx.
  assert.match(read('app/screening/layout.tsx'), /screeningEnabled\(\)\) notFound\(\)/);
  assert.match(read('lib/perf/feature.ts'), /GARCILOGA_PERF_EXTERNAL_FEEDBACK === "1"/);
  assert.match(read('lib/screening/feature.ts'), /GARCILOGA_SCREENING_BACKGROUND === "1"/);
});

test('bearer-token pages are never indexed and never leak the token via Referer', () => {
  for (const f of ['app/retro/[token]/page.tsx', 'app/consentimiento/[token]/page.tsx']) {
    const src = read(f);
    assert.match(src, /robots: \{ index: false, follow: false \}/, f);
    assert.match(src, /referrer: "no-referrer"/, f);
    assert.match(src, /force-dynamic/, f);
  }
});

test('screens never read individual guest answers and only call guarded RPCs for writes', () => {
  for (const f of files) {
    const src = read(f);
    assert.doesNotMatch(src, /perf_external_submissions/, f + ' must not query individual answers');
    assert.doesNotMatch(src.replace(/createHash\('?\"?sha256\"?'?\)\s*\.update\(/g, ''), /\.(insert|update|upsert|delete)\(/, f + ' must write through SECURITY DEFINER RPCs only');
    assert.doesNotMatch(src, /from\("screening_evidence_files"\)[^;]*\.(insert|update)/, f);
  }
});

test('mutating buttons ignore repeated clicks while pending (single interaction)', () => {
  for (const f of files.filter(f => f.endsWith('.tsx') && /useTransition/.test(read(f)))) {
    const src = read(f);
    assert.match(src, /if \([^)]*pending/, f);
    assert.match(src, /disabled=\{pending/, f);
  }
});

test('every RPC call on the new screens matches the SQL function name and parameter names', () => {
  const sql = readdirSync(join(root, 'supabase/migrations')).map(f => read('supabase/migrations/' + f)).join('\n');
  const sig = new Map();
  for (const m of sql.matchAll(/create (?:or replace )?function public\.([a-z_0-9]+)\s*\(([^)]*)\)/gi))
    sig.set(m[1], m[2].split(',').map(a => a.trim().split(/\s+/)[0]).filter(Boolean));
  const problems = [];
  for (const f of files) {
    for (const m of read(f).matchAll(/\.rpc\("([a-z_0-9]+)",\s*\{([^}]*)\}/g)) {
      const params = sig.get(m[1]);
      if (!params) { problems.push(`${f}: unknown RPC ${m[1]}`); continue; }
      for (const k of [...m[2].matchAll(/\b(p_[a-z_]+)\s*:/g)].map(x => x[1]))
        if (!params.includes(k)) problems.push(`${f}: ${m[1]} has no parameter ${k}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('evidence route authorizes with the user session before touching storage with the service client', () => {
  const src = read('app/api/screening/evidence/route.ts');
  const post = src.slice(src.indexOf('export async function POST'), src.indexOf('export async function GET'));
  const get = src.slice(src.indexOf('export async function GET'));
  assert.ok(post.indexOf('screening_evidence_register') < post.indexOf('createAdminSupabase()'), 'POST: RPC before service client');
  assert.ok(get.indexOf('screening_evidence_download') < get.indexOf('createAdminSupabase()'), 'GET: RPC before service client');
  assert.match(src, /createSignedUrl\(objectPath, 60/);
  assert.match(src, /Referrer-Policy", "no-referrer"/);
  assert.match(src, /screeningEnabled\(\)\) return json\(\{ error: "NOT_FOUND" \}, 404\)/);
  const sql = read('supabase/migrations/20261120090000_screening_evidence_and_redaction.sql');
  assert.match(sql, /'screening-evidence','screening-evidence',false/);
  assert.doesNotMatch(sql, /create policy [^;]* on storage\.objects/i, 'no client storage policies on the private bucket');
});
