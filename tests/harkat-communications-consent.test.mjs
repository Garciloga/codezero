import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Only owner can attest consent and every manual change is immutable-audited',()=>{
 const sql=read('supabase/migrations/20261110205000_harkat_communications_consent_admin.sql');
 const api=read('app/api/admin/crm/comunicaciones/preferencias/route.ts');
 assert.match(sql,/actor_user_id uuid not null references public\.profiles/);
 assert.match(sql,/action text not null check/);
 assert.match(sql,/security invoker/);
 assert.match(sql,/role='owner' and status='active'/);
 assert.match(sql,/crm_contacts/);
 assert.match(sql,/PREVIOUS_SUPPRESSION_REQUIRES_REVIEW/);
 assert.match(sql,/CONSENT_EVIDENCE_REQUIRED/);
 assert.match(sql,/insert into public\.harkat_communication_preference_audit/);
 assert.match(sql,/revoke all on public\.harkat_communication_preference_audit from public,anon,authenticated/);
 assert.match(sql,/revoke all on function public\.harkat_manage_communication_preference/);
 assert.match(api,/staff\.profile\.role!=='owner'/);
 assert.match(api,/isTrustedBrowserRequest/);
 assert.match(api,/attested!=='yes'/);
 assert.match(api,/consumeRateLimit/);
 assert.match(api,/harkat_manage_communication_preference/);
});
test('Consent UI stays opt-in and owner-scoped, never inferred from imported leads',()=>{
 const page=read('app/admin/crm/comunicaciones/preferencias/page.tsx');
 const center=read('app/admin/crm/comunicaciones/page.tsx');
 assert.match(page,/staff\.profile\.role!=='owner'/);
 assert.match(page,/Verificad|verificad/i);
 assert.match(page,/Consentimientos y exclusiones/);
 assert.match(page,/Aún no hay cambios manuales registrados/);
 assert.match(page,/no constituye autorización comercial/);
 assert.match(center,/Consentimientos y bajas/);
});
