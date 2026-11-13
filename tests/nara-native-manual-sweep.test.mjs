import test from 'node:test';
import assert from 'node:assert/strict';
import {runManualSiteSweep} from '../lib/nara/site-manual-sweep.mjs';

const response=(offset,total=31,{failures=0,skipped=0}={})=>{
  const visited=Math.min(5,total-offset);
  return {discovered:total,visited,indexed:visited-skipped,
    added:0,updated:0,unchanged:visited-skipped,retired:0,
    failures,skipped,nextOffset:offset+visited<total?offset+visited:null,
    batchFinished:offset+visited>=total};
};

test('a single owner action covers all 31 public pages in seven bounded batches and audits',async()=>{
  const offsets=[],progress=[];let audits=0;
  const out=await runManualSiteSweep({
    syncBatch:async offset=>{offsets.push(offset);return response(offset);},
    audit:async()=>{audits++;return {sitemapVerified:true,publicPagesDiscovered:31,complete:true,coveragePercent:100};},
    onProgress:p=>progress.push(p)
  });
  assert.deepEqual(offsets,[0,5,10,15,20,25,30]);
  assert.equal(audits,1);
  assert.equal(out.batches,7);
  assert.equal(out.finished,true);
  assert.equal(out.verified,true);
  assert.equal(out.totals.visited,31);
  assert.equal(out.nextOffset,0);
  assert.equal(progress.at(-1).totals.indexed,31);
  assert.equal(progress.at(-1).finished,true);
});

test('a final audit with missing or retired pages never claims verification',async()=>{
  const out=await runManualSiteSweep({
    syncBatch:async offset=>response(offset,11),
    audit:async()=>({sitemapVerified:true,publicPagesDiscovered:11,complete:false,coveragePercent:90.9})
  });
  assert.equal(out.finished,true);
  assert.equal(out.verified,false);
});

test('a partial crawl (207-style) is not a verified sweep even if an audit says complete',async()=>{
  const out=await runManualSiteSweep({
    syncBatch:async offset=>response(offset,6,offset===5?{failures:1}:{}),
    audit:async()=>({sitemapVerified:true,publicPagesDiscovered:6,complete:true,coveragePercent:100})
  });
  assert.equal(out.totals.failures,1);
  assert.equal(out.verified,false);
});

test('large public sitemap pauses at bounded nine batches without claiming completion',async()=>{
  const offsets=[];let audits=0;
  const out=await runManualSiteSweep({
    syncBatch:async offset=>{offsets.push(offset);return response(offset,100);},
    audit:async()=>{audits++;throw Error('audit must not run on partial sweep');}
  });
  assert.equal(out.batches,9);
  assert.equal(out.finished,false);
  assert.equal(out.nextOffset,45);
  assert.equal(out.verified,false);
  assert.equal(audits,0);
  assert.equal(offsets.length,9);
});

test('malformed, looping or inconsistent cursors are rejected before an audit',async()=>{
  const bad=[
    {...response(0),nextOffset:0},
    {...response(0),nextOffset:6},
    {...response(0),discovered:0},
    {...response(0),nextOffset:null,batchFinished:false},
    {...response(0),added:-1},
    {...response(0),indexed:6}
  ];
  for(const item of bad){
    await assert.rejects(()=>runManualSiteSweep({
      syncBatch:async()=>item,
      audit:async()=>{throw Error('audit should not run');}
    }),/SITE_SWEEP_/);
  }
});

test('changing sitemap during sweep aborts and does not claim complete',async()=>{
  let n=0;
  await assert.rejects(()=>runManualSiteSweep({
    syncBatch:async offset=>response(offset,++n===1?31:32),
    audit:async()=>{throw Error('must not audit');}
  }),/SITE_SWEEP_SITEMAP_CHANGED_OR_INVALID/);
});

test('a failed batch does not start the audit and leaves last validated cursor visible',async()=>{
  const progress=[];
  await assert.rejects(()=>runManualSiteSweep({
    syncBatch:async offset=>{
      if(offset===5)throw Error('HTTP 503');
      return response(offset);
    },
    audit:async()=>{throw Error('must not audit');},
    onProgress:p=>progress.push(p)
  }),/HTTP 503/);
  assert.equal(progress.length,1);
  assert.equal(progress[0].nextOffset,5);
});
