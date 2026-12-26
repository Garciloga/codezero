import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {requestNotificationFeed} from '../lib/notification-request-coalescer.mjs';
import {timeUntilAppearanceBoundary} from '../lib/appearance-boundary.mjs';

test('two bells in one authenticated workspace share only their in-flight fetch',async()=>{
  let hits=0,release;
  const load=()=>{hits++;return new Promise(resolve=>{release=()=>resolve({ok:true,json:async()=>({notices:[{id:'1'}]})});});};
  const first=requestNotificationFeed('user-a|es',load);
  const second=requestNotificationFeed('user-a|es',load);
  assert.equal(first,second);
  await Promise.resolve();
  assert.equal(hits,1);
  release();
  const responses=await Promise.all([first,second]);
  assert.deepEqual(responses[0],responses[1]);
  const third=requestNotificationFeed('user-a|es',load);
  assert.notEqual(third,first,'private notices are not cached beyond a single request');
  await Promise.resolve();release();await third;
  assert.equal(hits,2);
});

test('different accounts and languages never share private notice requests',async()=>{
  let calls=0;
  const load=async()=>{calls++;return {ok:true,json:async()=>({notices:[]})};};
  await Promise.all([
    requestNotificationFeed('user-a|es',load),
    requestNotificationFeed('user-b|es',load),
    requestNotificationFeed('user-a|en',load),
  ]);
  assert.equal(calls,3);
});
test('a failed notification request releases the slot so users can retry',async()=>{
  let calls=0;
  const load=async()=>{calls++;return {ok:calls>1,json:async()=>({notices:[]})};};
  await assert.rejects(requestNotificationFeed('retry-user|es',load),/NOTIFICATIONS_UNAVAILABLE/);
  await requestNotificationFeed('retry-user|es',load);
  assert.equal(calls,2);
});
test('a hung notification request is aborted and can be retried',async()=>{
  let signal;
  const hanging=(_url,options)=>{
    signal=options.signal;
    return new Promise(()=>{});
  };
  await assert.rejects(
    requestNotificationFeed('hung-user|es',hanging,15),/NOTIFICATIONS_TIMEOUT/
  );
  assert.equal(signal.aborted,true);
  await requestNotificationFeed('hung-user|es',async()=>({ok:true,json:async()=>({notices:[]})}));
});

test('theme refreshes at local 08:00 and 19:00, never every 30 seconds',()=>{
  const at=(h,m)=>new Date(2026,10,10,h,m,0,0);
  assert.equal(timeUntilAppearanceBoundary(at(7,59)),60_050);
  assert.equal(timeUntilAppearanceBoundary(at(8,0)),11*60*60*1000+50);
  assert.equal(timeUntilAppearanceBoundary(at(18,59)),60_050);
  assert.equal(timeUntilAppearanceBoundary(at(19,0)),13*60*60*1000+50);
});
test('search result activation never shifts focus back before the route is handled',()=>{
  const code=readFileSync(new URL('../app/components/navigation-search.tsx',import.meta.url),'utf8');
  assert.match(code,/router\.push\(results\[active\]\.href\);close\(false\)/);
  assert.match(code,/onClick=\{\(\)=>close\(false\)\}/);
  assert.match(code,/if\(restoreFocus\)requestAnimationFrame/);
});
