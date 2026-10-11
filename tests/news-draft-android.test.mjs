import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const draft = fs.readFileSync('docs/marketing/news-draft-android.ts', 'utf8');
const preview = fs.readFileSync('app/admin/marketing/news-drafts/page.tsx', 'utf8');
const notes = fs.readFileSync('lib/release-notes.ts', 'utf8');

test('Android announcement remains a nonpublic draft with no downloadable URL', () => {
  assert.match(draft, /editorialStatus: 'draft'/);
  assert.match(draft, /distributionStatus: 'private-beta'/);
  assert.match(draft, /downloadUrl: null/);
  assert.match(draft, /androidVersion: '1\.0\.1'/);
  assert.match(draft, /sourceVersion: '1\.0\.2'/);
  assert.doesNotMatch(notes, /2026-10-11-android-beta-v101/);
});
test('owner-only preview requires authentication and authorization before rendering', () => {
  assert.match(preview, /getServerUser\(\)/);
  assert.match(preview, /if \(!user\) redirect\('\/login'\)/);
  assert.match(preview, /await requireOwner\(user.id\)/);
  assert.match(preview, /catch \{ notFound\(\); \}/);
  assert.match(preview, /index: false, follow: false/);
  assert.match(preview, /translate="no"/);
  assert.match(preview, /href="\/news"/);
  assert.match(preview, /aria-disabled="true"/);
});
test('copy distinguishes APK beta from unreleased code and supports all four languages', () => {
  for (const lang of ['es:', 'en:', 'pt:', 'fr:']) assert.ok(draft.includes(lang));
  assert.match(draft, /Google Play/);
  assert.match(draft, /Coming soon/);
  assert.match(draft, /aab5e5330ac07d5b4eacfd8f7f46ff30905efca043386b0bcb24539ceeba5d1f/);
});
