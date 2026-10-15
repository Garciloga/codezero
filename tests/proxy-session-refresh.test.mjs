import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { NextRequest, NextResponse } from 'next/server.js';
import { refreshSession } from '../lib/refresh-session.mjs';
import { sealSupport, SUPPORT_COOKIE } from '../lib/support-session-crypto.mjs';

// Execute the real proxy with Node-resolvable imports; only TypeScript is removed.
const source = (await readFile(new URL('../proxy.ts', import.meta.url), 'utf8'))
  .replaceAll("'next/server'", JSON.stringify(import.meta.resolve('next/server.js')))
  .replaceAll("'@supabase/ssr'", JSON.stringify(import.meta.resolve('@supabase/ssr')))
  .replaceAll("'./lib/refresh-session.mjs'", JSON.stringify(new URL('../lib/refresh-session.mjs', import.meta.url).href))
  .replaceAll("'./lib/support-session-crypto.mjs'", JSON.stringify(new URL('../lib/support-session-crypto.mjs', import.meta.url).href));
const { proxy } = await import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64'));
const request = (path = '/dashboard', method = 'GET', cookie = '') => new NextRequest('https://qa.example.test' + path, { method, headers: { cookie } });

test('SSR refresh forwards rotated chunks to request, browser, and preserves auth headers across callbacks', async () => {
  const req = request('/dashboard', 'GET', 'sb-qa-auth-token.0=old; sb-qa-auth-token.1=old-part');
  let validations = 0;
  const createClient = (url, key, { cookies }) => {
    assert.equal(url, 'https://qa.example.test');
    assert.equal(key, 'public-test-key');
    assert.equal(cookies.getAll()[0].value, 'old');
    return { auth: { async getUser() {
      validations++;
      cookies.setAll([{ name: 'sb-qa-auth-token.0', value: 'rotated', options: { httpOnly: true, path: '/', sameSite: 'lax' } }], { Expires: '0', Pragma: 'no-cache' });
      cookies.setAll([{ name: 'sb-qa-auth-token.1', value: '', options: { maxAge: 0, path: '/' } }], { 'Cache-Control': 'no-cache' });
      return { data: { user: { id: 'synthetic-user' } }, error: null };
    } } };
  };
  const result = await refreshSession(req, NextResponse.next, createClient, 'https://qa.example.test', 'public-test-key');
  assert.equal(validations, 1);
  assert.equal(req.cookies.get('sb-qa-auth-token.0').value, 'rotated');
  assert.match(result.headers.get('x-middleware-request-cookie'), /sb-qa-auth-token.0=rotated/);
  assert.equal(result.headers.get('x-middleware-request-x-garciloga-path'), '/dashboard');
  assert.equal(result.cookies.get('sb-qa-auth-token.0').httpOnly, true);
  assert.equal(result.cookies.get('sb-qa-auth-token.1').maxAge, 0);
  assert.equal(result.headers.get('pragma'), 'no-cache');
  assert.equal(result.headers.get('expires'), '0');
  assert.equal(result.headers.get('cache-control'), 'private, no-store, max-age=0');
});

test('SSR helper propagates transport errors instead of pretending refresh succeeded', async () => {
  await assert.rejects(refreshSession(request(), NextResponse.next, () => ({ auth: { getUser: async () => { throw Error('synthetic-unavailable'); } } }), 'url', 'key'), /synthetic-unavailable/);
});

test('proxy forwards path without auth call for visitors, callback/API handlers and mutations', async () => {
  const env = { ...process.env };
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  try {
    for (const [path, method, cookie] of [['/dashboard', 'GET', ''], ['/auth/confirm', 'GET', 'sb-qa-auth-token=fake'], ['/api/account', 'GET', 'sb-qa-auth-token=fake'], ['/dashboard', 'POST', 'sb-qa-auth-token=fake'], ['/dashboard', 'GET', 'sb-qa-auth-token-code-verifier=proof']]) {
      const response = await proxy(request(path, method, cookie));
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('x-middleware-request-x-garciloga-path'), path);
    }
  } finally { process.env = env; }
});

test('proxy returns noncacheable 503 when existing session cannot be checked', async () => {
  const env = { ...process.env };
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  try {
    const response = await proxy(request('/dashboard', 'GET', 'sb-qa-auth-token.0=fake'));
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  } finally { process.env = env; }
});

test('support readonly, expiry and forbidden auth guard run before refresh', async () => {
  const env = { ...process.env };
  process.env.SUPABASE_SECRET_KEY = 'synthetic-support-secret';
  const cookie = (expires) => SUPPORT_COOKIE + '=' + sealSupport({ owner: 'owner', target: 'target', refresh: 'synthetic-refresh', expires }, process.env.SUPABASE_SECRET_KEY) + '; sb-qa-auth-token=fake';
  try {
    const readonly = await proxy(request('/dashboard', 'POST', cookie(Date.now() + 60000)));
    assert.equal(readonly.status, 403);
    assert.deepEqual(await readonly.json(), { error: 'SUPPORT_READ_ONLY' });
    for (const [path, expires] of [['/dashboard', Date.now() - 1000], ['/auth/confirm', Date.now() + 60000], ['/reset-password', Date.now() + 60000]]) {
      const response = await proxy(request(path, 'GET', cookie(expires)));
      assert.equal(response.status, 307);
      assert.equal(response.headers.get('location'), 'https://qa.example.test/support-return');
    }
    const response = await proxy(request('/api/admin/users/return', 'POST', cookie(Date.now() + 60000)));
    assert.equal(response.status, 200);
  } finally { process.env = env; }
});
