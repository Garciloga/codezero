import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hasUnsafePathSeparator} from '../lib/malformed-path.ts';

test('ordinary navigation and valid API paths are unchanged',()=>{
 for(const path of ['/','/login','/pricing','/about','/news','/descargas','/api/stripe/webhook','/guides/companies','/foo%20bar']){
  assert.equal(hasUnsafePathSeparator(path),false,path);
 }
});
test('malformed Windows-like separators are caught before Next resolves a nonexistent module',()=>{
 for(const path of ['/pricing%5C','/news%5c','/roadmap%255C','/about%25255c','/descargas\\','/guides/companies%5C','/api/finance%5c']){
  assert.equal(hasUnsafePathSeparator(path),true,path);
 }
});
test('proxy explicitly rejects malformed routes before session refresh and canonical redirection',()=>{
 const proxy=readFileSync('proxy.ts','utf8');
 const guard=proxy.indexOf('if(hasUnsafePathSeparator(path))');
 assert.ok(guard>0);
 assert.ok(proxy.indexOf('const canonical=')>guard);
 assert.ok(proxy.indexOf('refreshSession(request,headers)')>guard);
 assert.match(proxy,/status:400/);
});
