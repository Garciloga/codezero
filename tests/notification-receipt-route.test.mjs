import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('QA receipt endpoint is disabled outside local sandbox and requires raw-body HMAC',()=>{
 const s=read('app/api/internal/notification-email/receipt/route.ts');
 assert.match(s,/notificationEmailSandboxEnabled\(\)/);
 assert.match(s,/verifyNotificationReceiptSignature/);
 assert.match(s,/CODEZERO_NOTIFICATION_RECEIPT_SECRET/);
 assert.match(s,/TextDecoder\('utf-8',\{fatal:true\}\)/);
 assert.match(s,/size>4096/);
 assert.match(s,/parseNotificationReceipt/);
 assert.match(s,/record_notification_email_receipt/);
 assert.doesNotMatch(s,/export async function GET/);
});
test('draft records provider receipts idempotently and forbids exposing table to normal users',()=>{
 const sql=read('supabase/migrations/20261021090000_notification_email_outbox.sql');
 assert.match(sql,/create table if not exists public\.notification_email_receipts/);
 assert.match(sql,/event_id text primary key/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/for update;/);
 assert.match(sql,/on conflict\(event_id\) do nothing/);
 assert.match(sql,/current_setting\('role',true\) is distinct from 'service_role'/);
 assert.match(sql,/revoke all on function public\.record_notification_email_receipt/);
 assert.match(sql,/current_status when 'accepted' then 0 when 'delivered' then 1/);
});
