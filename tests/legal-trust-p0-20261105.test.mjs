import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const terms = read('app/(public)/terms/page.tsx');
const privacy = read('app/(public)/privacy/page.tsx');
const refunds = read('app/(public)/refunds/page.tsx');
const checkout = read('app/checkout/page.tsx');
const endpoint = read('app/api/stripe/checkout/route.ts');
const versions = read('lib/legal-document-version.ts');

test('public legal pages share explicit current versions with payment session metadata',()=>{
  assert.match(versions,/PUBLIC_TERMS_VERSION = "2026-11-05"/);
  assert.match(terms,/PUBLIC_TERMS_VERSION/);
  assert.match(refunds,/PUBLIC_REFUNDS_VERSION/);
  assert.match(privacy,/PUBLIC_PRIVACY_VERSION/);
  assert.equal((endpoint.match(/terms_version: PUBLIC_TERMS_VERSION/g)||[]).length,2);
  assert.doesNotMatch(endpoint,/terms_version: "2026-10-06"/);
});

test('subscriptions disclose both month and year recurrence consistently',()=>{
  assert.match(terms,/mensual o anual/);
  assert.match(refunds,/cada mes o cada año/);
  assert.match(refunds,/Perfil → Administrar suscripción/);
  assert.match(checkout,/Renovación automática mensual/);
  assert.match(checkout,/Pago anual/);
  assert.match(checkout,/se renueva cada año hasta que canceles/);
  assert.doesNotMatch(refunds,/renuevan automáticamente cada mes hasta que se cancelen/);
});

test('checkout requires two separate explicit confirmations before opening Stripe',()=>{
  assert.match(checkout,/const \[paymentAuthorization, setPaymentAuthorization\] = useState\(false\)/);
  assert.match(checkout,/const \[termsAccepted, setTermsAccepted\] = useState\(false\)/);
  assert.match(checkout,/if \(!termsAccepted\)/);
  assert.match(checkout,/termsAccepted: true/);
  assert.match(checkout,/He leído y acepto los Términos/);
  assert.match(checkout,/<Link href="\/terms">/);
  assert.match(checkout,/<Link href="\/refunds">/);
  assert.match(endpoint,/if \(payload.termsAccepted !== true\)/);
  assert.match(endpoint,/TERMS_ACCEPTANCE_REQUIRED/);
  assert.match(endpoint,/terms_acceptance_confirmed_at/);
});

test('legal scope includes workforce and talent without promising unverified readiness',()=>{
  for(const keyword of ['Garciloga Talent','organigrama','asistencia','personal'])assert.ok(terms.includes(keyword),keyword);
  for(const keyword of ['reclutamiento','postulantes','incapacidad','expedientes'])assert.ok(privacy.includes(keyword),keyword);
  assert.match(terms,/efectivamente habilitados/);
  assert.match(privacy,/se deben verificar sus bases jurídicas/);
  assert.match(refunds,/Servicios de pago único/);
});
