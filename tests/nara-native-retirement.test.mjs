import test from 'node:test';
import assert from 'node:assert/strict';
import {retiredSourceUrls} from '../lib/nara/site-sync-policy.mjs';
test('private, gone, or noindex pages must retire already indexed evidence',()=>{
 const urls=['/one','/two','/three','/four'].map(v=>'https://garciloga.com'+v);
 const scan={skipped:[
  {url:urls[0],reason:'NON_PUBLIC_DOCUMENT'},
  {url:urls[1],reason:'SOURCE_GONE'},
  {url:urls[2],reason:'PUBLIC_SOURCE_REDIRECTED'},
  {url:urls[3],reason:'NO_INDEXABLE_PUBLIC_MAIN'},
  {url:'https://evil.example.com/secret',reason:'SOURCE_GONE'},
  {url:urls[0],reason:'NON_PUBLIC_DOCUMENT'},
  {url:urls[1],reason:'TIMEOUT'}]};
 assert.deepEqual(retiredSourceUrls(scan),urls);
});
test('network or server failures alone never authorize deleting the corpus',()=>{
 assert.deepEqual(retiredSourceUrls({skipped:[],failures:[
  {url:'https://garciloga.com/prisma',reason:'SOURCE_UNAVAILABLE'}
 ]}),[]);
 assert.deepEqual(retiredSourceUrls({skipped:[
  {url:'https://garciloga.com/prisma',reason:'TIMEOUT'}]}),[]);
});
