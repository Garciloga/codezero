import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const migration=read('supabase/migrations/20261110200000_harkat_communications_delivery_outbox.sql');
const server=read('lib/harkat/communications-delivery-server.ts');
const privateRoute=read('app/api/internal/harkat-delivery/route.ts');
const queueRoute=read('app/api/admin/crm/comunicaciones/cola/route.ts');
const ownerUI=read('app/admin/crm/comunicaciones/[id]/page.tsx');

test('Outbox is private, one job per canonical recipient, no database-side sends',()=>{
 assert.match(migration,/recipient_id uuid not null unique references public\.harkat_communication_recipients/);
 assert.match(migration,/enable row level security/g);
 assert.match(migration,/revoke all on public\.harkat_communication_delivery_jobs from public,anon,authenticated/);
 assert.match(migration,/revoke all on function public\.harkat_claim_communication_batch\(integer,integer\)/);
 assert.match(migration,/unique index if not exists harkat_delivery_provider_unique/);
 assert.doesNotMatch(migration,/http_post|pg_net|net\.http_post|smtp|resend\.com/);
});
test('Queueing only owner prepared campaigns and scheduling separately from dispatch',()=>{
 assert.match(queueRoute,/staff\.profile\.role!=='owner'/);
 assert.match(queueRoute,/isTrustedBrowserRequest\(req\)/);
 assert.match(queueRoute,/HARKAT_BULK_QUEUE_ENABLED/);
 assert.match(queueRoute,/harkat_queue_communication/);
 assert.match(migration,/c\.status<>'prepared'/);
 assert.match(migration,/OUTBOX_INSERT_INCOMPLETE/);
 assert.match(ownerUI,/Confirmar campaña y programar destinatarios seleccionados/);
 assert.match(ownerUI,/HARKAT_BULK_QUEUE_ENABLED/);
 assert.doesNotMatch(queueRoute,/sendApprovedHarkatMessage|fetch\('https:\/\/api\.resend/);
});
test('Claimed jobs are not automatically released; uncertain provider results not blindly replayed',()=>{
 assert.match(migration,/for update of d skip locked/);
 assert.match(migration,/state in \('queued','retry'\)/);
 assert.match(migration,/claim_token=token/);
 assert.match(migration,/claim_token=p_lease and state='claimed'/);
 assert.match(migration,/reservations integer not null default 0 check\(reservations between 0 and 100\)/);
 assert.match(server,/providerStarted=true/);
 assert.match(server,/disposition='accepted'/);
 assert.match(server,/PROVIDER_RATE_LIMIT/);
 assert.match(server,/harkat_finish_communication_job/);
 assert.doesNotMatch(server,/setInterval|setTimeout|scheduleAt/);
});
test('Every send rechecks archived, CRM status, consent and opt-out before provider call',()=>{
 for(const clause of [
  'harkat_delivery_eligible','marketing_opt_out_at','marketing_consent_source',
  'crm_outbound_account_archives','crm_contacts','organization_contracts',
  'p.blocked_at is null','c.status=\'queued\''
 ])assert.ok(migration.includes(clause),clause);
 assert.match(server,/recipientEligibility\.data!==true/);
 assert.match(server,/harkatUnsubscribeUrl/);
 assert.match(server,/HARKAT_ATTACHMENT_BUCKET/);
 assert.match(server,/matchingFileSignature/);
 assert.match(server,/sendApprovedHarkatMessage/);
});
test('Delivery private endpoint is fail-closed and cannot be used by a browser session',()=>{
 assert.match(privateRoute,/timingSafeEqual/);
 assert.match(privateRoute,/HARKAT_DELIVERY_CRON_SECRET/);
 assert.match(privateRoute,/HARKAT_BULK_SEND_ENABLED/);
 assert.match(server,/HARKAT_BULK_SEND_ENABLED/);
 assert.match(server,/HARKAT_EMAIL_SENDING_APPROVED/);
 assert.match(server,/RESEND_API_KEY/);
 assert.match(server,/HARKAT_UNSUBSCRIBE_SECRET/);
 assert.match(server,/NEXT_PUBLIC_APP_URL/);
 assert.match(privateRoute,/export async function POST/);
 assert.doesNotMatch(privateRoute,/export async function GET/);
});
