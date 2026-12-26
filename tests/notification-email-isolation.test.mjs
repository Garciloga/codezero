import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 EMAIL_NOTICE_TYPES,approvedEmailRecipient,normalizeEmailNoticeTypes,
 notificationEmailSandboxEnabled,notificationEmailTemplate,validNotificationKey,
 validNotificationUser
} from '../lib/notification-email-policy.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const local={
 CODEZERO_NOTIFICATION_EMAIL:'1',CODEZERO_ENVIRONMENT:'sandbox',
 NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321',
 CODEZERO_NOTIFICATION_ALLOWED_EMAILS:'qa@codezero.example.test'
};
test('email delivery opt-in remains off for hosted or production environments',()=>{
 for(const env of [{},{...local,CODEZERO_NOTIFICATION_EMAIL:'0'},
  {...local,CODEZERO_ENVIRONMENT:'production'},
  {...local,VERCEL_ENV:'production'},
  {...local,NEXT_PUBLIC_SUPABASE_URL:'https://qa.supabase.co'}]){
  assert.equal(notificationEmailSandboxEnabled(env),false);
 }
 assert.equal(notificationEmailSandboxEnabled(local),true);
});
test('allowlist limits outgoing messages to authorized verified recipients',()=>{
 assert.equal(approvedEmailRecipient('qa@codezero.example.test',local),true);
 assert.equal(approvedEmailRecipient('client@example.com',local),false);
 assert.equal(approvedEmailRecipient('qa@codezero.example.test\r\nBcc:other@test.com',local),false);
});
test('opt-in types and idempotency keys must match bounded server contracts',()=>{
 assert.equal(EMAIL_NOTICE_TYPES.length,8);
 assert.deepEqual(normalizeEmailNoticeTypes(['ticket','ticket','review']),['review','ticket']);
 assert.equal(normalizeEmailNoticeTypes(['other']),null);
 assert.equal(normalizeEmailNoticeTypes(['ticket',42]),null);
 assert.equal(validNotificationKey('../token?secret'),false);
 assert.equal(validNotificationKey('message:org:event'),true);
 assert.equal(validNotificationKey('x'.repeat(161)),false);
 assert.equal(validNotificationUser('a1b2c3d4-1111-2222-3333-1234567890ab'),true);
 assert.equal(validNotificationUser('bad-id'),false);
});
test('templates never embed source content and support four languages',()=>{
 for(const category of EMAIL_NOTICE_TYPES)for(const locale of ['es','en','pt','fr']){
  const mail=notificationEmailTemplate(category,locale,'http://127.0.0.1:3000');
  assert.match(mail.subject,/Garciloga/);
  assert.match(mail.text,/\/notifications/);
  assert.match(mail.text,/\/notifications\/email-settings/);
  assert.ok(mail.text.length<500);
 }
 assert.throws(()=>notificationEmailTemplate('arbitrary','es','http://127.0.0.1:3000'));
});
test('database draft denies direct outbox access and deduplicates concurrent claims',()=>{
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 assert.match(sql,/unique nulls not distinct\(user_id,organization_id,event_key\)/);
 assert.match(sql,/enable row level security/g);
 assert.match(sql,/for update skip locked/);
 assert.match(sql,/security invoker/);
 assert.doesNotMatch(sql,/security definer/i);
 assert.doesNotMatch(sql,/create\s+trigger/i);
});
test('worker requires consent again at dispatch and retries with a bounded limit',()=>{
 const worker=read('lib/notification-email-server.ts');
 assert.match(worker,/notificationEmailEnabled\(\)/);
 assert.doesNotMatch(worker,/notificationEmailSandboxEnabled/);
 assert.match(worker,/pref\.data\?\.opted_in/);
 assert.match(worker,/email_confirmed_at/);
 assert.match(worker,/approvedEmailRecipient\(recipient\)/);
 assert.match(worker,/sendNotificationEmail/);
 assert.match(worker,/notificationFailureDisposition/);
 assert.match(worker,/finish_notification_email_attempt/);
 assert.match(worker,/scheduledNotificationAt/);
 assert.match(worker,/canDeliverNotificationOrganization/);
});
test('worker runs only via secret-protected POST or Vercel Cron GET',()=>{
 const endpoint=read('app/api/internal/notification-email/route.ts');
 assert.match(endpoint,/timingSafeEqual/);
 assert.match(endpoint,/expectedBytes\.length>=32/);
 assert.match(endpoint,/x-garciloga-job-secret/);
 assert.match(endpoint,/export async function POST/);
 // GET exists only for Vercel Cron and requires the Bearer CRON_SECRET header.
 assert.match(endpoint,/export async function GET/);
 assert.match(endpoint,/auth\.startsWith\('Bearer '\)/);
 assert.match(endpoint,/process\.env\.CRON_SECRET/);
 assert.doesNotMatch(endpoint,/searchParams/);
});
test('user-specific preferences reject cross-origin calls and require active verified session',()=>{
 const endpoint=read('app/api/notifications/email-preferences/route.ts');
 assert.match(endpoint,/trustedWorkspaceMutation/);
 assert.match(endpoint,/supportSession/);
 assert.match(endpoint,/email_confirmed_at/);
 assert.match(endpoint,/normalizeEmailNoticeTypes/);
 assert.match(endpoint,/consumeRateLimit/);
 assert.match(endpoint,/user_id:ctx.user.id/);
 assert.match(endpoint,/opted_in:opt==='1'/);
});
test('settings own a dedicated notifications page without edits to profile or identity',()=>{
 const page=read('app/notifications/email-settings/page.tsx');
 assert.match(page,/notificationEmailSandboxEnabled/);
 assert.match(page,/workspaceUser/);
 assert.match(page,/NotificationEmailPreferences/);
 const screen=read('app/components/notification-email-preferences.tsx');
 assert.match(screen,/name="opt_in"/);
 for(const locale of ['es','en','pt','fr'])assert.ok(screen.includes(locale+':{'));
});

test('quota reservations are atomic and scoped to a single claimed attempt',()=>{
 const worker=read('lib/notification-email-server.ts');
 const draft=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 assert.match(worker,/rpc\('reserve_notification_email_quota'/);
 assert.match(worker,/notificationQuotaDisposition\(reserved\)/);
 assert.match(read('lib/notification-email-quota-policy.mjs'),/ELIGIBILITY_CHANGED/);
 assert.match(worker,/QUOTA_UNAVAILABLE/);
 assert.doesNotMatch(worker,/\.in\('status',\['accepted','simulated'\]\)/);
 assert.match(draft,/primary key\(job_id,attempt_no\)/);
 assert.match(draft,/reserved_count between 0 and 10/);
 assert.match(draft,/on conflict\(user_id,quota_day\) do update/);
 assert.match(draft,/reserved_count<10/);
 assert.match(draft,/q\.id=p_id and q\.attempts=p_attempt and q\.status='sending'/);
 assert.match(draft,/pref\.opted_in/);
 assert.match(draft,/q\.category=any\(pref\.enabled_types\)/);
 assert.match(draft,/notification_email_suppressions blocked/);
 assert.match(draft,/return 'quota_exhausted'/);
 assert.match(draft,/return 'ineligible'/);
 assert.match(draft,/current_setting\('role',true\) is distinct from 'service_role'/);
});
test('bounce and complaint persistently suppress future messages even with prior consent',()=>{
 const worker=read('lib/notification-email-server.ts');
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 assert.match(worker,/notification_email_suppressions/g);
 assert.match(worker,/if\(blocked\.data\)return 'suppressed'/);
 assert.match(worker,/last_error_code:'DELIVERY_BLOCKED'/);
 assert.match(sql,/create table if not exists public\.notification_email_suppressions/);
 assert.match(sql,/if p_status in \('bounced','complained'\) then/);
 assert.match(sql,/when public\.notification_email_suppressions\.reason='complained'/);
 assert.match(sql,/revoke all on public\.notification_email_suppressions from public,anon,authenticated/);
});

test('email settings disclose bounce and complaint suspension without recipient data',()=>{
 const screen=read('app/components/notification-email-preferences.tsx');
 assert.match(screen,/notification_email_suppressions/);
 assert.match(screen,/suppression\.data/);
 assert.match(screen,/role="alert"/);
 for(const locale of ['es','en','pt','fr'])assert.ok(screen.includes(locale+':{blocked:'));
});

test('only temporary provider errors retry; malformed requests go to dead letter',()=>{
 const worker=read('lib/notification-email-server.ts');
 const adapter=read('lib/notification-email-adapters.mjs');
 assert.match(worker,/PROVIDER_PERMANENT/);
 assert.match(worker,/PROVIDER_TEMPORARY/);
 assert.match(worker,/notificationFailureDisposition\(code,job\.attempts\)/);
 assert.match(adapter,/notificationHttpFailureCode\(response\.status\)/);
 assert.match(worker,/markFailed\(admin,job,code\)/);
});

test('failure disposition is applied uniformly to permanent and retryable outcomes',()=>{
 const worker=read('lib/notification-email-server.ts');
 const adapter=read('lib/notification-email-adapters.mjs');
 assert.match(worker,/notificationFailureDisposition\(code,job\.attempts\)/);
 assert.match(adapter,/notificationHttpFailureCode\(response\.status\)/);
 assert.doesNotMatch(worker,/const permanent=\[/);
});

test('expired claims never contact provider and remain untouched for the worker that owns them',()=>{
 const worker=read('lib/notification-email-server.ts');
 const draft=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 assert.match(draft,/lease_started<=now\(\)-interval '15 minutes'/);
 assert.match(draft,/return 'stale_claim'/);
 assert.match(worker,/if\(quota\.action==='skip'\)/);
 assert.match(worker,/result\.stale\+\+;continue/);
 assert.ok(worker.indexOf("if(quota.action==='skip')")<worker.indexOf('const sent=await sendNotificationEmail'));
});

test('finalization rejects expired worker leases just as quota reservation does',()=>{
 const draft=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 const finish=draft.split('create or replace function public.finish_notification_email_attempt')[1]
  .split('revoke all on function public.claim_notification_email_batch')[0];
 assert.match(finish,/q\.locked_at>now\(\)-interval '15 minutes'/);
 assert.match(finish,/q\.status='sending' and q\.attempts=p_attempt/);
 assert.match(draft,/lease_started<=now\(\)-interval '15 minutes'/);
});

test('provider ID syntax is enforced in the SQL outbox and attempt transition, not only the adapter',()=>{
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 const adapter=read('lib/notification-email-adapters.mjs');
 const rule="^[A-Za-z0-9][A-Za-z0-9._:-]{7,179}$";
 assert.ok(sql.includes("provider_id text check(provider_id is null or provider_id ~ '"+rule+"'"));
 assert.ok(sql.includes("p_provider_id !~ '"+rule+"'"));
 assert.ok(adapter.includes(rule));
});

test('confirmed provider acceptance never enters automatic retry when persistence fails',()=>{
 const src=read('lib/notification-email-server.ts');
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 const failures=read('lib/notification-email-failures.mjs');
 assert.match(src,/begin_notification_email_provider_call/);
 assert.match(src,/providerAccepted=true/);
 assert.match(src,/if\(providerAccepted\)\{/);
 assert.match(src,/result\.uncertain\+\+;continue/);
 assert.ok(src.indexOf("begin_notification_email_provider_call")<src.indexOf('const sent=await sendNotificationEmail'));
 assert.match(sql,/provider_call_started_at is not null/);
 assert.match(sql,/SEND_OUTCOME_UNKNOWN/);
 assert.match(sql,/provider_call_started_at is null/);
 assert.match(failures,/PROVIDER_UNCERTAIN/);
});

test('provider send must be durably fenced after quota reservation and before HTTP dispatch',()=>{
 const worker=read('lib/notification-email-server.ts');
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 assert.match(worker,/begin_notification_email_provider_call/);
 assert.match(worker,/notificationProviderBeginDisposition\(begun\)/);
 assert.match(worker,/if\(beginError\)\{result\.uncertain\+\+;continue;\}/);
 assert.ok(worker.indexOf("reserve_notification_email_quota")<worker.indexOf("begin_notification_email_provider_call"));
 assert.ok(worker.indexOf("begin_notification_email_provider_call")<worker.indexOf("const sent=await sendNotificationEmail"));
 assert.match(sql,/provider_call_started_at is not null/);
 assert.match(sql,/SEND_OUTCOME_UNKNOWN/);
 assert.match(sql,/provider_call_started_at=case when p_status='pending' then null/);
 assert.match(sql,/from public\.notification_email_quota_reservations r/);
 assert.match(sql,/r\.job_id=q\.id and r\.attempt_no=p_attempt and r\.user_id=q\.user_id/);
 assert.match(sql,/grant execute on function public\.begin_notification_email_provider_call\(uuid,integer\) to service_role/);
});

test('late provider start handles revoked consent and stale leases without contacting provider',()=>{
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 const server=read('lib/notification-email-server.ts');
 const begin=sql.split('create or replace function public.begin_notification_email_provider_call')[1]
  .split('revoke all on function public.begin_notification_email_provider_call')[0];
 assert.match(begin,/returns text language plpgsql/);
 assert.match(begin,/pref\.opted_in/);
 assert.match(begin,/q\.category=any\(pref\.enabled_types\)/);
 assert.match(begin,/p\.status='active'/);
 assert.match(begin,/notification_email_suppressions blocked/);
 assert.match(begin,/m\.active and o\.active/);
 assert.match(begin,/return 'ineligible'/);
 assert.match(begin,/return 'stale_claim'/);
 assert.match(begin,/return 'started'/);
 assert.match(server,/if\(action==='suppress'\)/);
 assert.match(server,/if\(action==='skip'\)/);
 assert.match(server,/if\(action!=='send'\)/);
 assert.match(server,/ELIGIBILITY_CHANGED/);
});

test('SQL cannot invent provider acceptance or simulate a real provider attempt',()=>{
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 const finish=sql.split('create or replace function public.finish_notification_email_attempt')[1]
  .split('revoke all on function public.claim_notification_email_batch')[0];
 assert.match(finish,/p_status<>'accepted' or q\.provider_call_started_at is not null/);
 assert.match(finish,/p_status<>'simulated' or q\.provider_call_started_at is null/);
 assert.match(finish,/q\.attempts=p_attempt/);
 assert.match(finish,/q\.locked_at>now\(\)-interval '15 minutes'/);
});

test('uncertain provider response cannot become pending after a provider call',()=>{
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 const finish=sql.split('create or replace function public.finish_notification_email_attempt')[1]
  .split('revoke all on function public.claim_notification_email_batch')[0];
 assert.match(finish,/p_status<>'pending' or q\.provider_call_started_at is null/);
 assert.match(finish,/or p_error_code='PROVIDER_TEMPORARY'/);
 const failures=read('lib/notification-email-failures.mjs');
 assert.match(failures,/status===408\|\|status===425\|\|status>=500/);
 assert.match(failures,/return 'PROVIDER_UNCERTAIN'/);
});
