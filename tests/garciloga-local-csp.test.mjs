import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {localQaConnectSources} from '../lib/local-qa-csp.mjs';

const sandbox = Object.freeze({
  NODE_ENV:'development',
  GARCILOGA_LOCAL_QA:'1',
  CODEZERO_ENVIRONMENT:'sandbox',
  NEXT_PUBLIC_APP_URL:'http://127.0.0.1:3000',
  NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321'
});

test('local QA authorizes only loopback Supabase HTTP + WS connections',()=>{
  const sources=localQaConnectSources(sandbox);
  assert.equal(sources,' http://127.0.0.1:54321 ws://127.0.0.1:54321');
  assert.doesNotMatch(sources,/\*|localhost|https?:\/\/[^1]/);
});

test('production, preview and incomplete mode never expand CSP',()=>{
  for(const override of [
    {NODE_ENV:'production'}, {NODE_ENV:'test'},
    {GARCILOGA_LOCAL_QA:'0'}, {GARCILOGA_LOCAL_QA:undefined},
    {CODEZERO_ENVIRONMENT:'production'}, {CODEZERO_ENVIRONMENT:undefined},
    {VERCEL_ENV:'production'}, {NEXT_PUBLIC_APP_URL:'http://localhost:3000'},
    {NEXT_PUBLIC_APP_URL:'https://example.com'}, 
    {NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co'},
    {NEXT_PUBLIC_SUPABASE_URL:'http://localhost:54321'},
    {NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54322'},
    {NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321/anything'},
    {NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321?token=123'},
    {NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321@evil.invalid'}
  ]){
    assert.equal(localQaConnectSources({...sandbox,...override}),'',JSON.stringify(override));
  }
  assert.equal(localQaConnectSources({}), '');
});

test('Next security headers append guard output only to connect-src',()=>{
  const next=readFileSync(fileURLToPath(new URL('../next.config.ts',import.meta.url)),'utf8');
  assert.match(next,/import \{ localQaConnectSources \} from "\.\/lib\/local-qa-csp\.mjs";/);
  assert.match(next,/connect-src 'self' https:\/\/\*\.supabase\.co wss:\/\/\*\.supabase\.co\$\{localQaConnectSources\(process\.env\)\}/);
  assert.match(next,/frame-ancestors 'none'/);
  assert.match(next,/object-src 'none'/);
  assert.doesNotMatch(next,/unsafe-eval|connect-src\s*\*|http:\/\/\*|ws:\/\/\*/);
});
