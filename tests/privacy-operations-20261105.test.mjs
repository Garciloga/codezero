import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const page=read('app/privacy-requests/page.tsx');
const tickets=read('app/api/support/tickets/route.ts');
const profile=read('app/profile/page.tsx');
const notice=read('app/(public)/privacy/page.tsx');
const cookiePage=read('app/(public)/cookies/page.tsx');
const consent=read('lib/analytics-consent.ts');
const controls=read('app/components/analytics-consent-controls.tsx');
const tracker=read('app/components/site-visit.tsx');
const layout=read('app/layout.tsx');
const footer=read('app/components/public-footer.tsx');

test('privacy request intake only allows authenticated account-holder using existing private ticket flow',()=>{
  assert.match(page,/supabase\.auth\.getUser\(\)/);
  assert.match(page,/if \(!user\) redirect\("\/login"\)/);
  assert.match(page,/action="\/api\/support\/tickets"/);
  assert.match(page,/name="request_id" value=\{randomUUID\(\)\}/);
  assert.match(page,/name="category" value="privacidad"/);
  assert.match(page,/name="affected_module" value="account"/);
  assert.match(page,/Acceso a mis datos/);
  assert.match(page,/Rectificación de datos/);
  assert.match(page,/Cancelación o eliminación de datos/);
  assert.match(page,/Oposición al tratamiento/);
  assert.match(page,/Revocación del consentimiento/);
  assert.doesNotMatch(page,/supabase\.auth\.admin\.deleteUser|\.delete\(|\.rpc\("purge/);
  assert.match(tickets,/isTrustedBrowserRequest/);
  assert.match(tickets,/consumeRateLimit/);
  assert.match(tickets,/mutate_support_ticket/);
  assert.match(tickets,/"privacidad"/);
  assert.match(profile,/href="\/privacy-requests"/);
  assert.match(notice,/href="\/privacy-requests"/);
});

test('optional public telemetry is opt-in, with equal accept and reject choices',()=>{
  assert.match(consent,/return readAnalyticsChoice\(\) === "accepted"/);
  assert.match(consent,/window\.localStorage\.setItem\(ANALYTICS_CONSENT_KEY, choice\)/);
  assert.match(controls,/onClick=\{\(\)=>choose\("accepted"\)\}/);
  assert.match(controls,/onClick=\{\(\)=>choose\("rejected"\)\}/);
  assert.match(layout,/<AnalyticsConsentControls\/>/);
  assert.match(cookiePage,/mode="settings"/);
  assert.match(footer,/Cookies y preferencias/);
  assert.match(tracker,/if\(!optionalAnalyticsEnabled\(\)\)return/);
  assert.match(tracker,/if\(cancelled\|\|!optionalAnalyticsEnabled\(\)\)return/);
  assert.match(tracker,/window\.addEventListener\(ANALYTICS_CONSENT_CHANGED,schedule\)/);
  assert.match(tracker,/\/api\/metrics\/visit/);
});
