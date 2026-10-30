import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('Nara browser QA uses only synthetic release-fixture identities',()=>{
 const spec=read('tests/e2e/nara-handoff.spec.mjs');
 assert.match(spec,/release-supabase-fixture\.mjs/);
 assert.match(spec,/RELEASE_FIXTURE_LOGIN/);
 assert.match(spec,/RELEASE_PERSONAS/);
 assert.match(spec,/toHaveValue\('tecnico'\)/);
 assert.match(spec,/toHaveValue\('android'\)/);
 assert.match(spec,/No se pudo recuperar el borrador/);
 assert.match(spec,/sessionStorage\.getItem/);
 assert.doesNotMatch(spec,/SUPABASE_SECRET_KEY|STRIPE_SECRET_KEY|createAdminSupabase|service_role/);
});
test('Nara browser QA is registered in release and review configs',()=>{
 const file='nara-handoff.spec.mjs';
 assert.ok(read('playwright.release.config.mjs').includes(file));
 assert.ok(read('playwright.review.config.mjs').includes(file));
 const packageJson=JSON.parse(read('package.json'));
 assert.ok(packageJson.scripts['test:nara'].includes('tests/nara-e2e-registered.test.mjs'));
 assert.ok(packageJson.scripts['test:nara:e2e'].includes('playwright.release.config.mjs'));
});

test('Nara browser QA covers secret blocking, anonymous consent and narrow mobile controls',()=>{
 const spec=read('tests/e2e/nara-handoff.spec.mjs');
 assert.match(spec,/Nara blocks a secret before conversation or ticket prefill/);
 assert.match(spec,/No se ha añadido este mensaje/);
 assert.match(spec,/Anonymous visitors can ask Nara but cannot stage a support ticket/);
 assert.match(spec,/Iniciar sesión para abrir ticket/);
 assert.match(spec,/narrow Android viewport/);
 assert.match(spec,/setViewportSize\(\{width:360,height:780\}\)/);
 assert.match(spec,/toBeGreaterThanOrEqual\(44\)/);
});
