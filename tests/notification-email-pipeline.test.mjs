import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 EMAIL_NOTICE_TYPES,approvedEmailRecipient,normalizeEmailNoticeTypes,
 notificationEmailSandboxEnabled,notificationEmailProductionEnabled,notificationEmailEnabled,
 notificationEmailOrigin,notificationEmailTemplate,validNotificationKey,
 validNotificationUser
} from '../lib/notification-email-policy.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const env={
 CODEZERO_NOTIFICATION_EMAIL:'1',CODEZERO_ENVIRONMENT:'sandbox',
 NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321',
 CODEZERO_NOTIFICATION_ALLOWED_EMAILS:'qa@codezero.example.test,staff@codezero.example.test'
};
test('email module remains off by default, for production, and for hosted database URLs',()=>{
 assert.equal(notificationEmailSandboxEnabled({}),false);
 assert.equal(notificationEmailSandboxEnabled({...env,CODEZERO_NOTIFICATION_EMAIL:'0'}),false);
 assert.equal(notificationEmailSandboxEnabled({...env,CODEZERO_ENVIRONMENT:'production'}),false);
 assert.equal(notificationEmailSandboxEnabled({...env,VERCEL_ENV:'production'}),false);
 assert.equal(notificationEmailSandboxEnabled({...env,NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co'}),false);
 assert.equal(notificationEmailSandboxEnabled({...env,NEXT_PUBLIC_SUPABASE_URL:'http://evil.com'}),false);
 assert.equal(notificationEmailSandboxEnabled(env),true);
});
test('hosted QA needs an explicit non-production project ref',()=>{
 const qa={...env,NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',CODEZERO_SANDBOX_PROJECT_REF:'lfbviwinvgcydgcpfezp'};
 assert.equal(notificationEmailSandboxEnabled(qa),true);
 assert.equal(notificationEmailSandboxEnabled({...qa,CODEZERO_SANDBOX_PROJECT_REF:'otherprojectrefabcde'}),false);
 assert.equal(notificationEmailSandboxEnabled({...qa,NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co',CODEZERO_SANDBOX_PROJECT_REF:'kwfzhpapvpdatdfwhouf'}),false);
});
const prod={CODEZERO_NOTIFICATION_EMAIL_PRODUCTION:'1',CODEZERO_ENVIRONMENT:'production',VERCEL_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'};
test('production uses its own flag and only the production database',()=>{
 assert.equal(notificationEmailProductionEnabled(prod),true);
 assert.equal(notificationEmailEnabled(prod),true);
 assert.equal(notificationEmailProductionEnabled({...prod,CODEZERO_NOTIFICATION_EMAIL_PRODUCTION:'0'}),false);
 assert.equal(notificationEmailProductionEnabled({...prod,VERCEL_ENV:'preview'}),false);
 assert.equal(notificationEmailProductionEnabled({...prod,NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co'}),false);
 assert.equal(notificationEmailEnabled({...prod,CODEZERO_NOTIFICATION_EMAIL:'1',CODEZERO_NOTIFICATION_EMAIL_PRODUCTION:'0'}),false);
 assert.equal(approvedEmailRecipient('client@example.com',prod),true);
 assert.equal(approvedEmailRecipient('client@example.com\nBcc:x@y.z',prod),false);
 assert.equal(approvedEmailRecipient('not-an-email',prod),false);
});
test('email links use a bare origin; plain http only on localhost outside production',()=>{
 assert.equal(notificationEmailOrigin('https://garciloga.com/',prod),'https://garciloga.com');
 assert.equal(notificationEmailOrigin('https://garciloga.com',prod),'https://garciloga.com');
 assert.equal(notificationEmailOrigin('http://localhost:3000',env),'http://localhost:3000');
 assert.equal(notificationEmailOrigin('http://localhost:3000',prod),null);
 assert.equal(notificationEmailOrigin('http://evil.com',env),null);
 assert.equal(notificationEmailOrigin('https://garciloga.com/x?y=1',prod),null);
 assert.equal(notificationEmailOrigin('https://u:p@garciloga.com',prod),null);
 assert.equal(notificationEmailOrigin(undefined,prod),null);
});
test('only specifically approved recipient addresses may be used',()=>{
 assert.equal(approvedEmailRecipient('qa@codezero.example.test',env),true);
 assert.equal(approvedEmailRecipient('QA@CODEZERO.EXAMPLE.TEST',env),true);
 assert.equal(approvedEmailRecipient('client@example.com',env),false);
 assert.equal(approvedEmailRecipient('qa@codezero.example.test\nBcc:other@test.com',env),false);
 assert.equal(approvedEmailRecipient('qa@codezero.example.test',{...env,CODEZERO_NOTIFICATION_ALLOWED_EMAILS:''}),false);
});
test('category opt-in is explicit, normalized, and type checked',()=>{
 assert.equal(EMAIL_NOTICE_TYPES.length,8);
 assert.deepEqual(normalizeEmailNoticeTypes(['ticket','review','ticket']),['review','ticket']);
 assert.deepEqual(normalizeEmailNoticeTypes(['review','ticket']),['review','ticket']);
 assert.deepEqual(normalizeEmailNoticeTypes([]),[]);
 assert.equal(normalizeEmailNoticeTypes(['made_up']),null);
 assert.equal(normalizeEmailNoticeTypes(['ticket',4]),null);
});
test('outbox keys must be bounded identifiers, not arbitrary text',()=>{
 assert.ok(validNotificationUser('1a2b3c4d-1111-2222-3333-1234567890ab'));
 assert.ok(!validNotificationUser('foo'));
 assert.ok(validNotificationKey('ticket:123:1760314460000'));
 assert.ok(!validNotificationKey(''));
 assert.ok(!validNotificationKey('../evil?token=abc'));
 assert.ok(!validNotificationKey('t'.repeat(161)));
});
test('copy available in all four languages and never embeds source content',()=>{
 for(const locale of ['es','en','pt','fr']){
  for(const category of EMAIL_NOTICE_TYPES){
   const template=notificationEmailTemplate(category,locale,'http://127.0.0.1:3000');
   assert.match(template.subject,/Garciloga/);
   assert.ok(template.text.includes('http://127.0.0.1:3000/notifications'));
   assert.ok(template.text.includes('http://127.0.0.1:3000/profile'));
   assert.ok(template.text.length<500);
  }
 }
 assert.throws(()=>notificationEmailTemplate('billing','es','http://127.0.0.1:3000'));
});
test('SQL migration is additive with role isolation, dedupe, opt-in and concurrent claim',()=>{
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 assert.match(sql,/opted_in boolean not null default false/);
 assert.match(sql,/unique \(user_id,event_key\)/);
 assert.match(sql,/enable row level security/g);
 assert.match(sql,/to authenticated/);
 assert.match(sql,/to service_role/);
 assert.match(sql,/for update skip locked/);
 assert.match(sql,/security invoker/);
 assert.doesNotMatch(sql,/security definer/i);
 assert.doesNotMatch(sql,/create\s+trigger/i);
});
test('worker fails closed for disabled environments, unverified users and consent changes',()=>{
 const src=read('lib/notification-email-server.ts');
 assert.match(src,/notificationEmailEnabled\(\)/);
 assert.match(src,/email_confirmed_at/);
 assert.match(src,/pref\.data\?\.opted_in/);
 assert.match(src,/approvedEmailRecipient\(recipient\)/);
 assert.match(src,/profile\.data\?\.status==='active'/);
 assert.match(src,/CODEZERO_NOTIFICATION_SENDING_APPROVED/);
 assert.match(src,/CODEZERO_NOTIFICATION_SEND_MODE!=='resend'/);
 assert.match(src,/Idempotency-Key/);
 assert.match(src,/PROVIDER_UNCERTAIN/);
 assert.match(src,/\.eq\('status','sending'\)/);
 assert.doesNotMatch(src,/console\.log/);
});
test('job route is isolated and requires a long secret in a header',()=>{
 const route=read('app/api/internal/notification-email/route.ts');
 assert.match(route,/export async function POST/);
 assert.match(route,/export async function GET/);
 assert.match(route,/CRON_SECRET/);
 assert.doesNotMatch(route,/searchParams/);
 assert.match(route,/timingSafeEqual/);
 assert.match(route,/expected\.length<32/);
 assert.match(route,/CODEZERO_NOTIFICATION_JOB_SECRET/);
 assert.match(route,/x-garciloga-job-secret/);
 assert.match(route,/notificationEmailEnabled/);
});
test('preferences endpoint uses browser origin, session, verified email, rate limits and allowlist',()=>{
 const route=read('app/api/notifications/email-preferences/route.ts');
 assert.match(route,/trustedWorkspaceMutation/);
 assert.match(route,/supportSession/);
 assert.match(route,/email_confirmed_at/);
 assert.match(route,/normalizeEmailNoticeTypes/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/user_id:ctx\.user\.id/);
 assert.match(route,/opted_in:opt==='1'/);
});
test('UI has independent opt-in, saves no email unless enabled and supports four locales',()=>{
 const ui=read('app/components/notification-email-preferences.tsx');
 const page=read('app/profile/page.tsx');
 assert.match(ui,/name="opt_in"/);
 assert.match(ui,/name="enabled"/);
 assert.match(ui,/notificationEmailEnabled/);
 assert.match(ui,/localeContext/);
 for(const l of ['es','en','pt','fr'])assert.ok(ui.includes(l+':{'));
 assert.match(page,/NotificationEmailPreferences userId=\{user\.id\}/);
});
test('support notifications enqueue only after successful authorized ticket update',()=>{
 const route=read('app/api/admin/support/tickets/update/route.ts');
 assert.ok(route.indexOf('if (error) return')<route.indexOf('queueNotificationEmail('));
 assert.match(route,/requireAdmin/);
 assert.match(route,/ticket\.user_id,"ticket"/);
});
test('existing in-app notices and Supabase auth mails stay separate from optional emails',()=>{
 const notices=read('lib/notifications-server.ts');
 assert.match(notices,/notice_read_states/);
 assert.match(notices,/notice_preferences/);
 const config=read('supabase/config.toml');
 assert.match(config,/\[auth\.email\]/);
 assert.match(config,/migrations\][\s\S]*?enabled = false/);
});

test('academic and mentoring email producers run after authorized successful mutations',()=>{
 const training=read('app/api/role-training/route.ts');
 const review=read('app/api/role-training/review/route.ts');
 const mentoring=read('app/api/mentoring/route.ts');
 assert.ok(training.indexOf("if(error)return Response.json")<training.indexOf("queueNotificationEmail(recipient,'assignment'"));
 assert.ok(review.indexOf("if(error)return Response.json")<review.indexOf("queueNotificationEmail(s.user_id,'review'"));
 assert.match(training,/createHash\('sha256'\)/);
 assert.match(mentoring,/!r\.error&&isUuid\(target\)/);
 assert.match(mentoring,/record\?\.status===expectedStatus/);
 assert.match(mentoring,/queueNotificationEmail\(record\.learner_id,'mentoring'/);
});

test('team messages enqueue only for bounded active authorized audience after RPC',()=>{
 const route=read('app/api/company/messages/route.ts');
 assert.ok(route.indexOf("result=await admin.rpc('send_company_message'")<route.indexOf("queueNotificationEmail(id,'message'"));
 assert.match(route,/action==='send'&&!result\.error&&isUuid\(result\.data\)/);
 assert.match(route,/organization_team_members/);
 assert.match(route,/organization_memberships/);
 assert.match(route,/\.eq\('active',true\)/);
 assert.match(route,/audience\.data\.length<=50/);
 assert.match(route,/id!==session\.user\.id/);
 assert.match(route,/Promise\.allSettled/);
});

test('in-app feed orders mixed UTC, -06:00 and millisecond timestamps by instant',()=>{
 const src=read('lib/notifications-server.ts');
 assert.doesNotMatch(src,/b\.at\.localeCompare\(a\.at\)/);
 assert.match(src,/noticeInstant\(b\.at\)-noticeInstant\(a\.at\)/);
 // Same comparator as noticeInstant: text order would put the -06:00 item first.
 const at=['2026-10-18T05:00:00.000Z','2026-10-17T00:00:00-06:00','2026-10-18T01:00:00Z'];
 const instant=v=>{const t=Date.parse(v);return Number.isFinite(t)?t:0;};
 assert.deepEqual([...at].sort((a,b)=>instant(b)-instant(a)),[at[0],at[2],at[1]]);
});
