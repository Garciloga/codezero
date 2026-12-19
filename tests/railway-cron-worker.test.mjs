import test from 'node:test';
import assert from 'node:assert/strict';
import { matches,loadJobs,validateOrigin,runWorker } from '../scripts/railway-cron-worker.mjs';
test('all existing schedules loaded, no duplicate paths',()=>{
  const jobs=loadJobs();
  assert.equal(jobs.length,14);
  assert.equal(new Set(jobs.map(j=>j.path)).size,14);
});
test('daily, weekly, hourly and minute expressions match UTC',()=>{
  const d=new Date('2026-12-14T13:15:00Z');
  assert.equal(matches('15 13 * * 1',d),true);
  assert.equal(matches('15 13 * * 2',d),false);
  assert.equal(matches('*/5 * * * *',d),true);
  assert.equal(matches('* * * * *',d),true);
  assert.equal(matches('23 * * * *',d),false);
  assert.throws(()=>matches('0 1 1 * 1',d));
  assert.throws(()=>matches('0 99 * * *',d));
});
test('only Railway origins permitted, disabled by default',async()=>{
  assert.equal(validateOrigin('http://codezero.railway.internal:8080'),'http://codezero.railway.internal:8080');
  assert.equal(validateOrigin('https://codezero-production.up.railway.app'),'https://codezero-production.up.railway.app');
  assert.throws(()=>validateOrigin('https://www.garciloga.com'));
  assert.throws(()=>validateOrigin('https://codezero-production.up.railway.app/path'));
  await runWorker({});
  await assert.rejects(runWorker({GARCILOGA_RAILWAY_CRON_ENABLED:'1'}));
});
