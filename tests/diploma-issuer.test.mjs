import test from 'node:test';
import assert from 'node:assert/strict';
import { issueWorkspaceDiploma, workspaceDiplomaContract } from '../lib/workspace-diploma-issuer.ts';
const user = '00000000-0000-4000-8000-000000000001';
const diploma = '00000000-0000-4000-8000-000000000002';
const qa = { CODEZERO_ENVIRONMENT: 'sandbox', CODEZERO_WORKSPACE_SANDBOX: '1', CODEZERO_SANDBOX_PROJECT_REF: 'lfbviwinvgcydgcpfezp', NEXT_PUBLIC_SUPABASE_URL: 'https://lfbviwinvgcydgcpfezp.supabase.co', VERCEL_ENV: 'preview' };
const prod = { CODEZERO_WORKSPACE_PRODUCTION: '1', CODEZERO_ENVIRONMENT: 'production', VERCEL_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: 'https://kwfzhpapvpdatdfwhouf.supabase.co' };
function fixture({ rows = [{ id: 1001, level_number: 1 }], queryError = null, rpcError = null, rpcData = [{ id: diploma, user_id: user, level_number: 1, level_id: 1001 }], throws = false } = {}) {
    const calls = [];
    const client = { from(table) { assert.equal(table, 'levels'); calls.push(['from', table]); return { select(columns) { assert.equal(columns, 'id,level_number'); return { eq(k, v) { assert.equal(k, 'level_number'); assert.equal(v, 1); return { eq(k, v) { assert.equal(k, 'status'); assert.equal(v, 'published'); return { limit: async (n) => { assert.equal(n, 2); if (throws)
                            throw Error('private provider failure'); return { data: rows, error: queryError }; } }; } }; } }; } }; }, rpc: async (name, args) => { calls.push(['rpc', name, args]); if (throws)
            throw Error('private provider failure'); return { data: rpcData, error: rpcError }; } };
    return { calls, run: (input = {}) => issueWorkspaceDiploma({ env: qa, createClient: () => client, userId: user, level: 1, ...input }) };
}
test('only verified QA uses the ID contract; legacy production remains number-based', () => {
    assert.equal(workspaceDiplomaContract(qa), 'level-id-v2');
    assert.equal(workspaceDiplomaContract(prod), 'level-number-v1');
    assert.equal(workspaceDiplomaContract({ ...prod, CODEZERO_DIPLOMA_RPC_CONTRACT: 'level-id-v2' }), 'level-number-v1');
    assert.equal(workspaceDiplomaContract({ ...qa, CODEZERO_DIPLOMA_RPC_CONTRACT: 'level-number-v1' }), 'level-id-v2');
    assert.equal(workspaceDiplomaContract({ ...qa, CODEZERO_SANDBOX_PROJECT_REF: 'local', NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:1', CODEZERO_DIPLOMA_RPC_CONTRACT: 'level-id-v2' }), 'level-id-v2');
    assert.equal(workspaceDiplomaContract({ ...qa, CODEZERO_SANDBOX_PROJECT_REF: 'local', NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:1', CODEZERO_DIPLOMA_RPC_CONTRACT: 'unknown' }), null);
});
test('disabled, mixed and forged targets never create a privileged client', async () => {
    for (const env of [{}, { ...qa, VERCEL_ENV: 'production' }, { ...qa, NEXT_PUBLIC_SUPABASE_URL: prod.NEXT_PUBLIC_SUPABASE_URL }, { ...prod, VERCEL_ENV: 'preview' }]) {
        assert.deepEqual(await issueWorkspaceDiploma({ env, createClient: () => { throw Error('must not create'); }, userId: user, level: 1 }), { status: 'disabled' });
    }
});
test('invalid learner and block input never reaches the database', async () => {
    for (const level of [0, 16, NaN, Infinity, 1.1, '1', null])
        assert.equal((await fixture().run({ level })).status, 'invalid_input');
    for (const userId of ['', null, 'forged-user'])
        assert.equal((await fixture().run({ userId })).status, 'invalid_input');
});
test('number 1 resolves to database ID 1001 and named p_level_id without sending p_level', async () => {
    const f = fixture();
    assert.deepEqual(await f.run(), { status: 'issued', id: diploma });
    assert.deepEqual(f.calls.at(-1), ['rpc', 'issue_workspace_diploma', { p_user: user, p_level_id: '1001' }]);
});
test('legacy production keeps p_level and does not query a QA-shaped catalog', async () => {
    const f = fixture({ rpcData: [{ id: diploma, user_id: user, level_number: 1 }] });
    assert.equal((await f.run({ env: prod })).status, 'issued');
    assert.deepEqual(f.calls, [['rpc', 'issue_workspace_diploma', { p_user: user, p_level: 1 }]]);
});
test('missing, duplicate, mismatched or unreadable published blocks never issue anything', async () => {
    for (const options of [{ rows: [] }, { rows: [{ id: 1001, level_number: 1 }, { id: 1002, level_number: 1 }] }, { rows: [{ id: 1001, level_number: 2 }] }, { rows: [{ id: 1001, level_number: '1' }] }, { rows: [null] }, { rows: null }, { queryError: { message: 'private' } }, { throws: true }]) {
        const f = fixture(options);
        assert.equal((await f.run()).status, 'unavailable');
        assert.equal(f.calls.filter(c => c[0] === 'rpc').length, 0);
    }
});
test('bigint IDs retain exact digits and reject precision loss or invalid ranges', async () => {
    const f = fixture({ rows: [{ id: '9223372036854775807', level_number: 1 }], rpcData: [{ id: diploma, user_id: user, level_number: 1, level_id: '9223372036854775807' }] });
    assert.equal((await f.run()).status, 'issued');
    assert.equal(f.calls.at(-1)[2].p_level_id, '9223372036854775807');
    for (const id of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '9223372036854775808', '001', '1e3', {}, null]) {
        const f = fixture({ rows: [{ id, level_number: 1 }] });
        assert.equal((await f.run()).status, 'unavailable');
        assert.equal(f.calls.length, 1);
    }
});
test('RPC failure never falls back to a different signature or retries an award', async () => {
    const f = fixture({ rpcError: { code: 'PGRST202', message: 'function not found' } });
    assert.equal((await f.run()).status, 'unavailable');
    assert.equal(f.calls.filter(c => c[0] === 'rpc').length, 1);
});
test('known incomplete, inactive and unpublished decisions remain non-success', async () => {
    for (const message of ['BLOCK_INCOMPLETE', 'INACTIVE_LEARNER', 'INVALID_BLOCK'])
        assert.deepEqual(await fixture({ rpcError: { message } }).run(), { status: 'not_eligible' });
});
test('empty, multiple or mismatched award rows never masquerade as saved', async () => {
    const valid = { id: diploma, user_id: user, level_number: 1, level_id: 1001 };
    for (const rpcData of [null, [], [valid, valid], [{ ...valid, id: 'bad' }], [{ ...valid, user_id: diploma }], [{ ...valid, level_number: 2 }], [{ ...valid, level_id: 1 }], { ...valid }])
        assert.deepEqual(await fixture({ rpcData }).run(), { status: 'unavailable' });
});
test('client construction and transport failures stay generic', async () => {
    assert.deepEqual(await fixture().run({ createClient: () => { throw Error('sensitive configuration'); } }), { status: 'unavailable' });
    assert.deepEqual(await fixture().run({ createClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ limit: async () => ({ data: [{ id: 1001, level_number: 1 }], error: null }) }) }) }) }), rpc: async () => { throw Error('private'); } }) }), { status: 'unavailable' });
});
