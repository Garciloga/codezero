import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8');

test('Talent OD evaluation hides private exercises until valid consent is active', () => {
  const route = read('app/api/talent/on-demand/evaluations/candidate/route.ts');
  const ui = read('app/talent/on-demand/evaluacion/evaluation-client.tsx');
  assert.match(route, /const canReadExercise=ctx\.ready&&consentValid/);
  assert.match(route, /prompt:canReadExercise\?/);
  assert.match(route, /rubric:canReadExercise\?/);
  assert.doesNotMatch(route, /const canReadExercise=canAccept/);
  assert.match(route, /ctx\.invite\.accepted_by===ctx\.user\.id/);
  assert.match(route, /status:'revoked'/);
  assert.match(ui, /data\.prompt\?<section>/);
  assert.match(ui, /El ejercicio y sus criterios estarán disponibles una vez que autorices/);
});

test('Talent OD presentation consent ties invitation to the exact verified employer', () => {
  const api = read('app/api/talent/on-demand/consentimiento/route.ts');
  assert.match(api, /\.eq\('id',req\.data\.account_id\)\.eq\('owner_user_id',req\.data\.owner_user_id\)/);
  assert.match(api, /\.select\('id,account_id,owner_user_id,position_title,status,confidentiality'\)/);
  assert.match(api, /candidate\.data\.email_hash!==contactHash\(normalizeEmail\(user\.email\)\)/);
  assert.match(api, /status:'revoked'/);
  assert.match(api, /if\(!account\.data\)return \{error:'INVITATION_NOT_FOUND',status:404\}/);
});

test('Opportunities requires payment authorization and separate terms acceptance', () => {
  const ui = read('app/components/opportunity-purchase.tsx');
  const api = read('app/api/opportunities/checkout/route.ts');
  assert.match(ui, /\[termsAccepted,setTermsAccepted\]=useState\(false\)/);
  // Rediseño fase 3: Checkbox de app/ui (casilla nativa accesible por dentro), sin cambio de lógica.
  assert.match(ui, /<Checkbox isSelected=\{termsAccepted\} onChange=\{setTermsAccepted\}>/);
  assert.match(ui, /<Checkbox isSelected=\{consent\} onChange=\{setConsent\}>/);
  assert.match(ui, /disabled=\{!consent\|\|!termsAccepted\|\|busy\}/);
  assert.match(ui, /href="\/terms"/);
  assert.match(ui, /href="\/refunds"/);
  assert.match(ui, /paymentAuthorization:consent,termsAccepted/);
  assert.match(api, /body\.paymentAuthorization!==true/);
  assert.match(api, /body\.termsAccepted!==true/);
  assert.match(api, /TERMS_ACCEPTANCE_REQUIRED/);
  assert.match(api, /terms_version:PUBLIC_TERMS_VERSION/);
  assert.match(api, /subscription_data:\{metadata\}/);
});

test('Seats requires independent renewal consent for new checkout and amendments', () => {
  const ui = read('app/teams/seats/purchase.tsx');
  const api = read('app/api/stripe/seats/route.ts');
  assert.match(ui, /name="terms_accepted" value="1" type="checkbox" required/);
  assert.match(ui, /href="\/terms"/);
  assert.match(ui, /href="\/refunds"/);
  assert.match(api, /form\.get\('terms_accepted'\)!=='1'/);
  assert.match(api, /TERMS_ACCEPTANCE_REQUIRED/);
  assert.match(api, /terms_version:PUBLIC_TERMS_VERSION/);
  assert.match(api, /metadata:\{\.\.\.subscription\.metadata,garciloga_seat_order:orderId/);
  assert.match(api, /payment_behavior:'pending_if_incomplete'/);
});

test('independent historical Talent finance checkout retains separate consent and billing portal', () => {
  const route = read('app/api/talent/billing/checkout/route.ts');
  assert.match(route, /f\.get\('terms'\)==='yes'\?'talent-billing-v1':''/);
  assert.match(route, /const manage=f\.get\('operation'\)==='portal'/);
});
