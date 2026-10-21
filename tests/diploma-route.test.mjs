import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { NextResponse } from 'next/server.js';
import { boundedForm, FORM_LIMIT_BYTES } from '../lib/bounded-form.ts';
import { workspaceEnabled, trustedWorkspaceMutation } from '../lib/workspace-sandbox.ts';
import { issueWorkspaceDiploma } from '../lib/workspace-diploma-issuer.ts';
const user = '00000000-0000-4000-8000-000000000001';
const award = '00000000-0000-4000-8000-000000000002';
const qa = { CODEZERO_ENVIRONMENT: 'sandbox', CODEZERO_WORKSPACE_SANDBOX: '1', CODEZERO_SANDBOX_PROJECT_REF: 'lfbviwinvgcydgcpfezp', NEXT_PUBLIC_SUPABASE_URL: 'https://lfbviwinvgcydgcpfezp.supabase.co', VERCEL_ENV: 'preview', NEXT_PUBLIC_APP_URL: 'https://fixture.example.test' };
function load(file, mocks) { const code = ts.transpileModule(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText; const out = { exports: {} }; new Function('require', 'module', 'exports', code)(name => { if (!(name in mocks))
    throw Error('Missing mock ' + name); return mocks[name]; }, out, out.exports); return out.exports; }
async function withEnv(run) { const old = Object.fromEntries(Object.keys(qa).map(k => [k, process.env[k]])); Object.assign(process.env, qa); try {
    return await run();
}
finally {
    for (const [k, v] of Object.entries(old)) {
        if (v === undefined)
            delete process.env[k];
        else
            process.env[k] = v;
    }
} }
function fixture({ enabled = true, context = { user: { id: user } }, rpcError = null, rpcData = [{ id: award, user_id: user, level_number: 1, level_id: 1001 }], throwOnRpc = false } = {}) {
    const calls = [];
    let clients = 0, sessions = 0;
    const client = { from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ limit: async () => ({ data: [{ id: 1001, level_number: 1 }], error: null }) }) }) }) }), rpc: async (name, args) => { calls.push(args); if (throwOnRpc)
            throw Error('private failure'); return { data: rpcData, error: rpcError }; } };
    const admin = { createAdminSupabase: () => { clients++; return client; } };
    const issuer = { issueWorkspaceDiploma };
    const route = load('app/api/diplomas/issue/route.ts', { 'next/server': { NextResponse }, '../../../../lib/workspace-server': { workspaceUser: async () => { sessions++; return context; } }, '../../../../lib/admin': admin, '../../../../lib/workspace-sandbox': { workspaceEnabled: () => enabled && workspaceEnabled(), trustedWorkspaceMutation }, '../../../../lib/workspace-diploma-issuer': issuer, '../../../../lib/bounded-form': { boundedForm, FORM_LIMIT_BYTES } });
    const automatic = load('lib/workspace-diploma-server.ts', { 'server-only': {}, './admin': admin, './workspace-diploma-issuer': issuer });
    return { route, automatic, calls, get clients() { return clients; }, get sessions() { return sessions; } };
}
const request = (body = 'level=1', origin = 'https://fixture.example.test') => new Request('https://fixture.example.test/api/diplomas/issue', { method: 'POST', headers: { ...(origin ? { origin } : {}), 'content-type': 'application/x-www-form-urlencoded' }, body });
test('disabled, cross-origin, absent-origin and unauthenticated posts do not create an admin client', async () => withEnv(async () => {
    for (const [options, req, status] of [[{ enabled: false }, request(), 404], [{}, request('level=1', 'https://attacker.example.test'), 403], [{}, request('level=1', null), 403], [{ context: null }, request(), 401]]) {
        const f = fixture(options);
        assert.equal((await f.route.POST(req)).status, status);
        assert.equal(f.clients, 0);
    }
}));
test('malformed, out-of-range and oversized browser forms never issue a diploma', async () => withEnv(async () => {
    for (const [body, status] of [['level=0', 400], ['level=16', 400], ['level=1.1', 400], ['level=oops', 400], ['level=', 400], ['level=1&level=2', 400], ['level=0x1', 400], ['level=1e0', 400], ['level=1&padding=' + 'x'.repeat(FORM_LIMIT_BYTES), 413]]) {
        const f = fixture();
        assert.equal((await f.route.POST(request(body))).status, status);
        assert.equal(f.clients, 0);
    }
}));
test('manual mobile/browser form uses verified session owner and exact QA ID, then redirects 303', async () => withEnv(async () => {
    const f = fixture();
    const response = await f.route.POST(request('level=1&user_id=' + award + '&p_level_id=999'));
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('location'), 'https://fixture.example.test/diplomas/1');
    assert.deepEqual(f.calls, [{ p_user: user, p_level_id: '1001' }]);
}));
test('returned RPC errors, empty awards and transport failures redirect to failed, without details', async () => withEnv(async () => {
    for (const options of [{ rpcError: { message: 'private provider details' } }, { rpcData: [] }, { throwOnRpc: true }]) {
        const f = fixture(options);
        const response = await f.route.POST(request());
        assert.equal(response.status, 303);
        assert.equal(response.headers.get('location'), 'https://fixture.example.test/diplomas/1?saved=failed');
        assert.equal(await response.text(), '');
        assert.equal(f.calls.length, 1);
    }
}));
test('optional automatic issuance resolves normally on database and transport failures', async () => withEnv(async () => {
    for (const options of [{}, { rpcError: { message: 'BLOCK_INCOMPLETE' } }, { throwOnRpc: true }]) {
        const f = fixture(options);
        await assert.doesNotReject(() => f.automatic.maybeIssueWorkspaceDiploma(user, 1));
        assert.deepEqual(f.calls, [{ p_user: user, p_level_id: '1001' }]);
    }
}));
