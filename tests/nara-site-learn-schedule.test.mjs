import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Production Nara answers only from nara_site_pages. Without a scheduled, bounded
// learning run the index goes stale and new public guides are never learned.
test('site learning is scheduled hourly and uses a batch accepted by the shared sync service',()=>{
 const vercel=JSON.parse(readFileSync('vercel.json','utf8'));
 assert.deepEqual(vercel.crons.filter(c=>c.path==='/api/cron/nara-site-learn'),
  [{path:'/api/cron/nara-site-learn',schedule:'23 * * * *'}]);
 const route=readFileSync('app/api/cron/nara-site-learn/route.ts','utf8');
 assert.match(route,/planDailySiteSync\(sitemap,result\.data,5,new Date\(\)\)/);
 // Still gated: both flags, cron secret and the approved storage boundary.
 assert.match(route,/GARCILOGA_NARA_SITE_AUTOLEARN_ENABLED/);
 assert.match(route,/authenticatedSiteLearnCron/);
 assert.match(route,/approvedSiteLearningStorage\(\)/);
});

test('every site-learning run logs its outcome without secrets or page text',()=>{
 const route=readFileSync('app/api/cron/nara-site-learn/route.ts','utf8');
 assert.match(route,/type:'nara_site_learn'/);
 assert.match(route,/secretLongEnough/);
 assert.doesNotMatch(route,/console\.log\([^)]*(CRON_SECRET\)|authorization|page_text)/);
});

test('scheduled batch fits the shared sync service limit',()=>{
 const route=readFileSync('app/api/cron/nara-site-learn/route.ts','utf8');
 const service=readFileSync('lib/nara/site-sync-server.ts','utf8');
 const batch=Number(route.match(/planDailySiteSync\(sitemap,result\.data,(\d+),new Date\(\)\)/)?.[1]);
 const max=Number(service.match(/urls\.length>(\d+)/)?.[1]);
 assert.ok(Number.isInteger(batch)&&Number.isInteger(max)&&batch>=1&&batch<=max);
});
