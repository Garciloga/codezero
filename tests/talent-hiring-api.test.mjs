import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { uuid } from './fixtures/talent-foundation.mjs';
const moduleUrl = (s) =>
  'data:text/javascript;base64,' + Buffer.from(s).toString('base64');
const compile = (p) =>
  ts.transpileModule(readFileSync(p, 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText;
const input = moduleUrl(compile('lib/talent/hiring/input.ts'));
const flags = moduleUrl(compile('lib/talent/core/flags.ts'));
globalThis.__hiringTest = { user: { id: uuid(13) }, calls: [], error: null };
const deps = moduleUrl(
  `export async function getServerUser(){return {data:{user:globalThis.__hiringTest.user}}} export function createAdminSupabase(){return {rpc:async(name,args)=>{globalThis.__hiringTest.calls.push({name,args});return {data:{version:1},error:globalThis.__hiringTest.error}}}}`,
);
const server = moduleUrl(
  compile('lib/talent/hiring/server.ts')
    .replace("import 'server-only';", '')
    .replaceAll("'../../supabase-server'", JSON.stringify(deps))
    .replaceAll("'../../admin'", JSON.stringify(deps))
    .replaceAll("'../core/flags'", JSON.stringify(flags))
    .replaceAll("'./input'", JSON.stringify(input)),
);
const api = await import(
  moduleUrl(
    compile(
      'app/api/talent/hiring/[organizationId]/[clientId]/[vacancyId]/route.ts',
    )
      .replaceAll(
        "'next/server'",
        JSON.stringify(
          pathToFileURL(resolve('node_modules/next/server.js')).href,
        ),
      )
      .replaceAll(
        "'../../../../../../../lib/talent/hiring/server'",
        JSON.stringify(server),
      )
      .replaceAll(
        "'../../../../../../../lib/talent/hiring/input'",
        JSON.stringify(input),
      ),
  )
);
const { NextRequest } = await import('next/server.js');
const context = {
  params: Promise.resolve({
    organizationId: uuid(1),
    clientId: uuid(101),
    vacancyId: uuid(111),
  }),
};
const url =
  'http://localhost:3000/api/talent/hiring/' +
  [uuid(1), uuid(101), uuid(111)].join('/');
test('real route and service enforce flags, session actor, CSRF and safe errors', async () => {
  const state = globalThis.__hiringTest;
  delete process.env.TALENT_ENABLED;
  delete process.env.TALENT_HIRING_ROOM_ENABLED;
  assert.equal((await api.GET(new NextRequest(url), context)).status, 404);
  assert.equal(state.calls.length, 0);
  process.env.TALENT_ENABLED = '1';
  process.env.TALENT_HIRING_ROOM_ENABLED = '1';
  state.user = null;
  assert.equal((await api.GET(new NextRequest(url), context)).status, 403);
  assert.equal(state.calls.length, 0);
  state.user = { id: uuid(13) };
  const request = (origin) =>
    new NextRequest(url, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'comment',
        requestId: uuid(500),
        expectedVersion: 0,
        applicationId: uuid(131),
        text: 'Hello',
        actor: uuid(11),
      }),
    });
  assert.equal(
    (await api.POST(request('https://evil.example'), context)).status,
    403,
  );
  assert.equal(state.calls.length, 0);
  const response = await api.POST(request('http://localhost:3000'), context);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal(state.calls[0].args.p_actor, uuid(13));
  assert.equal(state.calls[0].args.p_input.actor, undefined);
  state.error = { message: 'SQL internal secret schema' };
  const bad = await api.GET(new NextRequest(url), context);
  assert.equal(bad.status, 400);
  assert.equal(JSON.stringify(await bad.json()).includes('secret'), false);
  state.error = { message: 'TALENT_VERSION_CONFLICT' };
  assert.equal(
    (await api.POST(request('http://localhost:3000'), context)).status,
    409,
  );
  state.error = null;
  process.env.TALENT_FLAGS_DISABLED = 'talent.hiring_room';
  assert.equal((await api.GET(new NextRequest(url), context)).status, 404);
  delete process.env.TALENT_FLAGS_DISABLED;
  delete process.env.TALENT_ENABLED;
  delete process.env.TALENT_HIRING_ROOM_ENABLED;
});
