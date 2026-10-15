import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractApplicationContract, projectionColumns, reconcileDataContract, validateCatalogSnapshot, runDataContractCli, QA_REF } from '../scripts/garciloga-data-contract.mjs';
const now = new Date('2026-10-15T21:20:00Z');
const extract = source => extractApplicationContract([{ path: 'app/example.ts', source }]);
const table = (extra = {}) => ({ schema: 'public', name: 'profiles', kind: 'r', rls: true, force_rls: false, security_invoker: false, columns: [{ name: 'id', type: 'uuid', nullable: false }], policies: [{ name: 'own', roles: ['authenticated'], command: 'SELECT', permissive: 'PERMISSIVE' }], grants: [{ role: 'authenticated', privilege: 'SELECT' }], ...extra });
const snapshot = (catalog = {}) => ({ schema_version: 1, project_ref: QA_REF, catalog: { captured_at: now.toISOString(), relations: [table()], functions: [], foreign_keys: [], ...catalog } });
const compare = (contract, catalog = snapshot()) => reconcileDataContract(contract, catalog, { now });
test('AST ignores comments, decoy string literals and Array/Buffer.from', () => {
    const c = extract(`// db.from('fake')\nconst decoy="db.rpc('fake')";Array.from('letters');Buffer.from('bytes');db.from('profiles').select('id').eq('id',user.id);`);
    assert.deepEqual(c.relations.map(x => x.name), ['profiles']);
    assert.deepEqual(c.relations[0].columns, ['id']);
    assert.equal(c.rpcs.length, 0);
});
test('bracket access, explicit schemas and scalar aliases/JSON columns are traced', () => {
    const c = extract(`db.schema('codezero_private')['from']('audit')['select']('label:id,payload->>kind');`);
    assert.equal(c.relations[0].schema, 'codezero_private');
    assert.deepEqual(c.relations[0].columns, ['id', 'payload']);
});
test('default/wildcard selects do not invent a column; nested or cast projections remain unresolved', () => {
    assert.equal(extract(`db.from('profiles').select();`).relations[0].wildcard, true);
    const p = projectionColumns('id,author:profiles(id,full_name),created_at::text');
    assert.deepEqual(p.columns, ['id']);
    assert.deepEqual(p.unresolved, ['cast_projection', 'joined_or_aggregate_projection']);
    assert.deepEqual(projectionColumns('id,broken(').unresolved, ['invalid_projection']);
});
test('storage references are kept separate from SQL relations', () => {
    const c = extract(`db.storage.from('profile-photos').createSignedUrl(key,60);db.from('profiles').select('id');`);
    assert.deepEqual(c.relations.map(x => x.name), ['profiles']);
    assert.equal(c.storage_references[0].bucket, 'profile-photos');
});
test('dynamic tables, projections, RPC arguments and detached methods never disappear', () => {
    const c = extract(`db.from(name);db.from('profiles').select(fields);db.rpc(fn,args);db.rpc('save',{...values});const detached=db.from;`);
    for (const kind of ['dynamic_relation', 'dynamic_projection', 'dynamic_rpc', 'dynamic_rpc_arguments', 'indirect_database_method'])
        assert.ok(c.unresolved.some(x => x.kind === kind), kind);
    assert.equal(compare(c).structurally_compatible, false);
});
test('incomplete or unparseable code cannot create a reassuring empty contract', () => {
    assert.throws(() => extract('const a=1'), /EMPTY_APPLICATION_CONTRACT/);
    assert.throws(() => extract('const value = ( ;'), /SOURCE_PARSE_FAILED/);
});
test('source fingerprint and resource ordering are independent of input order', () => {
    const a = { path: 'app/a.ts', source: "db.from('profiles').select('id');" }, b = { path: 'lib/b.ts', source: "db.rpc('noop');" };
    assert.deepEqual(extractApplicationContract([a, b]), extractApplicationContract([b, a]));
    assert.notEqual(extractApplicationContract([a, b]).source_fingerprint, extractApplicationContract([{ ...a, source: a.source + ' ' }, b]).source_fingerprint);
});
test('missing relation and column are different actionable diagnostics', () => {
    const c = extract(`db.from('profiles').select('id,full_name');db.from('teams').select('id');`), r = compare(c);
    assert.deepEqual(r.missing_relations, ['public.teams']);
    assert.deepEqual(r.missing_columns, [{ relation: 'public.profiles', column: 'full_name' }]);
    assert.equal(r.structurally_compatible, false);
});
test('exact schema names prevent private/public relation collisions', () => {
    const c = extract(`db.schema('private_scope').from('profiles').select('id');`);
    assert.deepEqual(compare(c).missing_relations, ['private_scope.profiles']);
});
test('named RPC arguments must satisfy required parameters; trailing defaults are allowed', () => {
    const f = { schema: 'public', name: 'save', identity_arguments: 'p_id uuid, p_note text', parameters: [{ name: 'p_id', type: 'uuid' }, { name: 'p_note', type: 'text' }], required_count: 1, security_definer: false };
    assert.equal(compare(extract(`db.rpc('save',{p_id:user.id});`), snapshot({ functions: [f] })).rpc_issues.length, 0);
    assert.equal(compare(extract(`db.rpc('save',{p_note:'x'});`), snapshot({ functions: [f] })).rpc_issues[0].issue, 'RPC_ARGUMENT_MISMATCH');
    assert.equal(compare(extract(`db.rpc('save',{p_id:1,unknown:2});`), snapshot({ functions: [f] })).rpc_issues[0].issue, 'RPC_ARGUMENT_MISMATCH');
});
test('overloaded RPC ambiguity fails closed instead of selecting an arbitrary function', () => {
    const f = { schema: 'public', name: 'save', identity_arguments: 'p_id uuid', parameters: [{ name: 'p_id', type: 'uuid' }], required_count: 1, security_definer: true };
    const g = { ...f, identity_arguments: 'p_id text', parameters: [{ name: 'p_id', type: 'text' }] };
    assert.equal(compare(extract(`db.rpc('save',{p_id:user.id});`), snapshot({ functions: [f, g] })).rpc_issues[0].issue, 'AMBIGUOUS_RPC_OVERLOAD');
});
test('exposed tables without RLS and non-invoker views require review', () => {
    const c = extract(`db.from('profiles').select('id');`);
    assert.equal(compare(c, snapshot({ relations: [table({ rls: false })] })).security_warnings[0].issue, 'EXPOSED_TABLE_WITHOUT_RLS');
    assert.equal(compare(c, snapshot({ relations: [table({ kind: 'v', rls: false })] })).security_warnings[0].issue, 'EXPOSED_VIEW_REQUIRES_REVIEW');
    assert.equal(compare(c, snapshot({ relations: [table({ kind: 'v', rls: false, security_invoker: true })] })).security_warnings.length, 0);
});
test('structural compatibility never grants E2E or production approval', () => {
    const r = compare(extract(`db.from('profiles').select('id');`));
    assert.equal(r.structurally_compatible, true);
    assert.equal(r.e2e_certified, false);
    assert.equal(r.production_approved, false);
    assert.ok(r.limitations.some(x => x.includes('disabled code')));
});
test('wrong project, stale/future capture, missing metadata and duplicates fail closed', () => {
    for (const s of [{ ...snapshot(), project_ref: 'kwfzhpapvpdatdfwhouf' }, snapshot({ captured_at: '2025-01-01' }), snapshot({ captured_at: '2027-01-01' }), snapshot({ relations: [] }), snapshot({ relations: [table(), table()] }), snapshot({ functions: [{ schema: 'public', name: 'bad' }] }), { ...snapshot(), catalog: null }])
        assert.throws(() => validateCatalogSnapshot(s, { now }));
    assert.throws(() => validateCatalogSnapshot(snapshot(), { now: new Date('invalid') }), /INVALID_CAPTURE_WINDOW/);
});
test('metadata query contains catalog reads only and never selects customer rows or writes', () => {
    const sql = readFileSync(new URL('../scripts/garciloga-catalog-readonly.sql', import.meta.url), 'utf8');
    assert.match(sql, /pg_attribute/);
    assert.match(sql, /pg_constraint/);
    assert.match(sql, /pg_proc/);
    const statements = sql.replace(/'(?:''|[^'])*'/g, "''").replace(/--[^\n]*/g, '');
    assert.doesNotMatch(statements, /\b(?:insert|update|delete|alter|drop|grant|revoke|truncate|execute|copy)\b/i);
    assert.doesNotMatch(sql, /from\s+(?:public|auth|storage)\./i);
});
test('CLI exit codes distinguish compatible, known drift and invalid inputs without any network', () => {
    const root = mkdtempSync(join(tmpdir(), 'garciloga-contract-'));
    try {
        mkdirSync(join(root, 'app'));
        mkdirSync(join(root, 'lib'));
        writeFileSync(join(root, 'app', 'fixture.ts'), "db.from('profiles').select('id');");
        writeFileSync(join(root, 'qa.json'), JSON.stringify(snapshot()));
        const args = ['--snapshot', 'qa.json', '--source-sha', 'a'.repeat(40)];
        let out = '';
        assert.equal(runDataContractCli(args, { root, now, out: s => out = s }), 0);
        assert.equal(JSON.parse(out).report.e2e_certified, false);
        writeFileSync(join(root, 'app', 'fixture.ts'), "db.from('profiles').select('missing');");
        assert.equal(runDataContractCli(args, { root, now, out: () => { } }), 1);
        assert.throws(() => runDataContractCli(['--apply'], { root, now }), /USAGE/);
        writeFileSync(join(root, 'qa.json'), JSON.stringify({ ...snapshot(), project_ref: 'production' }));
        assert.throws(() => runDataContractCli(args, { root, now, out: () => { } }), /UNTRUSTED_SNAPSHOT_TARGET/);
    }
    finally {
        rmSync(root, { recursive: true, force: true });
    }
});
test('malformed grants, policy roles and view security metadata cannot suppress warnings', () => {
    for (const extra of [{ grants: [{}] }, { policies: [{ name: 'x', command: 'SELECT', roles: 'authenticated', permissive: 'PERMISSIVE' }] }, { security_invoker: 'true' }, { force_rls: null }])
        assert.throws(() => validateCatalogSnapshot(snapshot({ relations: [table(extra)] }), { now }));
});
