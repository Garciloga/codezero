import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Vercel cron is registered but contains no path to an ungated provider',()=>{
 const config=JSON.parse(read('vercel.json'));
 const schedules=config.crons.filter(x=>x.path==='/api/cron/harkat-communications');
 assert.equal(schedules.length,1);
 assert.equal(schedules[0].schedule,'* * * * *');
 const route=read('app/api/cron/harkat-communications/route.ts');
 assert.match(route,/export async function GET/);
 assert.match(route,/timingSafeEqual/);
 assert.match(route,/process\.env\.CRON_SECRET/);
 assert.match(route,/HARKAT_SCHEDULED_DISPATCH_ENABLED/);
 assert.match(route,/HARKAT_BULK_SEND_ENABLED/);
 assert.match(route,/processHarkatEmailBatch/);
 assert.doesNotMatch(route,/RESEND_API_KEY.*\|\|.*true/);
});
test('An API method or missing flags cannot bypass private existing worker',()=>{
 const route=read('app/api/internal/harkat-delivery/route.ts');
 assert.match(route,/export async function POST/);
 assert.match(route,/timingSafeEqual/);
 assert.match(route,/HARKAT_DELIVERY_CRON_SECRET/);
 assert.match(route,/HARKAT_BULK_SEND_ENABLED/);
 const worker=read('lib/harkat/communications-delivery-server.ts');
 assert.match(worker,/HARKAT_EMAIL_SENDING_APPROVED/);
 assert.match(worker,/HARKAT_UNSUBSCRIBE_SECRET/);
 assert.match(worker,/RESEND_API_KEY/);
});
