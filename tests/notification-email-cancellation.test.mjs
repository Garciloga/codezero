import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('cancellation has sandbox, session, CSRF, rate limit and bounded form protection',()=>{
 const route=read('app/api/notifications/email-schedule/route.ts');
 assert.match(route,/notificationEmailSandboxEnabled\(\)/);
 assert.match(route,/trustedWorkspaceMutation/);
 assert.match(route,/supportSession/);
 assert.match(route,/boundedForm\(req,1024\)/);
 assert.match(route,/validNotificationUser\(job\)/);
 assert.match(route,/workspaceUser\(\)/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/p_user:session\.user\.id,p_job:job/);
 assert.doesNotMatch(route,/export async function GET/);
});
test('cancelled jobs are atomic and recorded without an email, requiring future unclaimed work',()=>{
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 assert.match(sql,/create or replace function public\.cancel_notification_email_job/);
 assert.match(sql,/p_user uuid,p_job uuid/);
 assert.match(sql,/where id=p_job and user_id=p_user and status='pending' and attempts=0/);
 assert.match(sql,/scheduled_for>now\(\)/);
 assert.match(sql,/values\(cancelled_id,0,'cancelled'\)/);
 assert.match(sql,/check\(\(attempt_no=0 and status='cancelled'\)/);
 assert.match(sql,/attempt_no between 1 and 5 and status<>'cancelled'/);
 assert.match(sql,/revoke all on function public\.cancel_notification_email_job/);
 assert.match(sql,/grant execute on function public\.cancel_notification_email_job\(uuid,uuid\) to service_role/);
});
test('schedule UI shows only the authenticated users future unclaimed jobs',()=>{
 const screen=read('app/notifications/email-settings/page.tsx');
 assert.match(screen,/notificationEmailSandboxEnabled\(\)/);
 assert.match(screen,/\.eq\('user_id',session\.user\.id\)/);
 assert.match(screen,/\.eq\('status','pending'\)/);
 assert.match(screen,/\.eq\('attempts',0\)/);
 assert.match(screen,/\.gt\('scheduled_for',new Date\(\)\.toISOString\(\)\)/);
 assert.match(screen,/\.limit\(20\)/);
 assert.match(screen,/\/api\/notifications\/email-schedule/);
 assert.match(screen,/pending\.error/);
});
