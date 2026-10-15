import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { createClient } from '@supabase/supabase-js';
import { issueWorkspaceDiploma } from '../lib/workspace-diploma-issuer.ts';
const captured = JSON.parse(readFileSync(new URL('./fixtures/diploma-qa-contract.json', import.meta.url), 'utf8'));
const user = '00000000-0000-4000-8000-000000000001';
const outsider = '00000000-0000-4000-8000-000000000002';
const qa = { CODEZERO_ENVIRONMENT: 'sandbox', CODEZERO_WORKSPACE_SANDBOX: '1', CODEZERO_SANDBOX_PROJECT_REF: 'lfbviwinvgcydgcpfezp', NEXT_PUBLIC_SUPABASE_URL: 'https://lfbviwinvgcydgcpfezp.supabase.co', VERCEL_ENV: 'preview' };
async function setup() {
    const db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 create table profiles(id uuid primary key references auth.users,status text,full_name text);
 create table courses(id bigint primary key,slug text,status text);
 create table levels(id bigint primary key,level_number integer,title text,status text,course_id bigint references courses);
 create table lessons(id bigint primary key,level_id bigint references levels,status text);
 create table exercises(id bigint primary key,lesson_id bigint references lessons,status text);
 create table exercise_attempts(user_id uuid,exercise_id bigint,is_correct boolean);
 create table lesson_progress(user_id uuid,lesson_id bigint,status text,progress_percent integer);
 create table level_exams(id bigint primary key,level_id bigint references levels,status text,passing_score numeric);
 create table exam_attempts(user_id uuid,exam_id bigint,passed boolean,score numeric);
 create table level_projects(id bigint primary key,level_id bigint references levels,status text);
 create table project_submissions(user_id uuid,project_id bigint,status text);
 create table issued_block_diplomas(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users,
 level_id bigint not null references levels,level_number integer not null check(level_number between 1 and 15),
 learner_name text not null,block_title text not null,requirements jsonb not null,issued_at timestamptz not null default now(),unique(user_id,level_id));
 insert into auth.users values('${user}'),('${outsider}');
 insert into profiles values('${user}','active','Persona de prueba'),('${outsider}','active','Otra persona de prueba');
 insert into courses values(9,'fixture-only','published');insert into levels values(1001,1,'Bloque sintético','published',9);
 insert into lessons values(21,1001,'published'),(22,1001,'draft');
 insert into exercises values(31,21,'published'),(32,21,'published'),(33,21,'draft');
 insert into exercise_attempts values('${user}',31,true),('${user}',32,true);
 insert into lesson_progress values('${user}',21,'completed',100);
 insert into level_exams values(41,1001,'published',80);insert into exam_attempts values('${user}',41,true,85);
 insert into level_projects values(51,1001,'published');insert into project_submissions values('${user}',51,'approved');
 grant usage on schema public to anon,authenticated,service_role;
 grant all on all tables in schema public to service_role;`);
    // Execute the exact captured QA body, not a rewritten imitation of its eligibility checks.
    await db.exec(captured.definition);
    await db.exec('revoke all on function public.issue_workspace_diploma(uuid,bigint) from public,anon,authenticated; grant execute on function public.issue_workspace_diploma(uuid,bigint) to service_role;');
    return db;
}
const issue = (db, actor = user, id = 1001) => db.query('select * from public.issue_workspace_diploma($1::uuid,$2::bigint)', [actor, id]);
const count = async (db) => (await db.query('select count(*)::integer as n from issued_block_diplomas')).rows[0].n;
test('captured QA RPC uses real PostgreSQL: eligibility, role boundary, idempotency and rollback', async (t) => {
    const db = await setup();
    try {
        await t.test('anonymous and authenticated cannot invoke server-only issuer', async () => {
            for (const role of ['anon', 'authenticated']) {
                await db.exec('set role ' + role);
                await assert.rejects(() => issue(db), /permission denied/);
                await db.exec('reset role');
            }
            assert.equal(await count(db), 0);
        });
        await t.test('level number cannot be substituted for a database ID', async () => { await assert.rejects(() => issue(db, user, 1), /INVALID_BLOCK/); assert.equal(await count(db), 0); });
        const negatives = [
            ['missing exercise evidence', `delete from exercise_attempts where exercise_id=32`, 'BLOCK_INCOMPLETE'],
            ['incorrect exercise', `update exercise_attempts set is_correct=false where exercise_id=31`, 'BLOCK_INCOMPLETE'],
            ['another learner evidence', `update exercise_attempts set user_id='${outsider}'`, 'BLOCK_INCOMPLETE'],
            ['incomplete progress', `update lesson_progress set progress_percent=99`, 'BLOCK_INCOMPLETE'],
            ['uncompleted lesson', `update lesson_progress set status='started'`, 'BLOCK_INCOMPLETE'],
            ['exam below threshold despite passed flag', `update exam_attempts set score=79`, 'BLOCK_INCOMPLETE'],
            ['failed exam', `update exam_attempts set passed=false`, 'BLOCK_INCOMPLETE'],
            ['project awaiting review', `update project_submissions set status='submitted'`, 'BLOCK_INCOMPLETE'],
            ['inactive learner', `update profiles set status='suspended' where id='${user}'`, 'INACTIVE_LEARNER'],
            ['unpublished level', `update levels set status='draft'`, 'INVALID_BLOCK'],
            ['unpublished course', `update courses set status='draft'`, 'INVALID_BLOCK'],
            ['missing published lessons', `update lessons set status='draft'`, 'BLOCK_INCOMPLETE'],
            ['missing published exams', `update level_exams set status='draft'`, 'BLOCK_INCOMPLETE']
        ];
        for (const [name, change, error] of negatives)
            await t.test(name, async () => {
                await db.exec('begin');
                try {
                    await db.exec(change);
                    await assert.rejects(() => issue(db), new RegExp(error));
                }
                finally {
                    await db.exec('rollback');
                }
                assert.equal(await count(db), 0);
            });
        await t.test('an application transaction can roll back issuance and safely retry', async () => {
            await db.exec('begin');
            await issue(db);
            assert.equal(await count(db), 1);
            await db.exec('rollback');
            assert.equal(await count(db), 0);
        });
        await t.test('service role creates one durable snapshot and retries return the same award', async () => {
            await db.exec('set role service_role');
            const first = (await issue(db)).rows[0];
            const second = (await issue(db)).rows[0];
            await db.exec('reset role');
            assert.equal(await count(db), 1);
            assert.equal(first.id, second.id);
            assert.equal(first.level_id, 1001);
            assert.equal(first.level_number, 1);
            assert.deepEqual(first.requirements.lessons, [21]);
            assert.deepEqual(first.requirements.exams, [41]);
            assert.deepEqual(first.requirements.projects, [51]);
            assert.equal(first.requirements.version, 2);
            assert.equal((await db.query('select count(*)::int as n from issued_block_diplomas where user_id=$1', [outsider])).rows[0].n, 0);
        });
    }
    finally {
        await db.close();
    }
});
test('actual Supabase SDK HTTP serialization bridges resolved ID to captured PostgreSQL RPC', async () => {
    const db = await setup();
    const requests = [];
    let server;
    try {
        server = createServer(async (req, res) => {
            try {
                const url = new URL(req.url, 'http://fixture.local');
                requests.push({ method: req.method, path: url.pathname, query: url.search });
                res.setHeader('content-type', 'application/json');
                if (req.method === 'GET' && url.pathname === '/rest/v1/levels') {
                    assert.equal(url.searchParams.get('level_number'), 'eq.1');
                    assert.equal(url.searchParams.get('status'), 'eq.published');
                    assert.equal(url.searchParams.get('limit'), '2');
                    return res.end(JSON.stringify((await db.query("select id,level_number from levels where level_number=$1 and status='published' limit 2", [1])).rows));
                }
                if (req.method === 'POST' && url.pathname === '/rest/v1/rpc/issue_workspace_diploma') {
                    let body = '';
                    for await (const chunk of req)
                        body += chunk;
                    const args = JSON.parse(body);
                    assert.deepEqual(Object.keys(args).sort(), ['p_level_id', 'p_user']);
                    assert.equal(args.p_level_id, '1001');
                    return res.end(JSON.stringify((await issue(db, args.p_user, args.p_level_id)).rows));
                }
                res.statusCode = 404;
                res.end('{}');
            }
            catch (error) {
                res.statusCode = 400;
                res.end(JSON.stringify({ code: 'P0001', message: error.message }));
            }
        });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        const client = createClient('http://127.0.0.1:' + server.address().port, 'fixture-only-service-key', { auth: { persistSession: false, autoRefreshToken: false } });
        const call = () => issueWorkspaceDiploma({ env: qa, createClient: () => client, userId: user, level: 1 });
        const first = await call();
        assert.equal(first.status, 'issued');
        assert.deepEqual(await call(), first);
        assert.equal(await count(db), 1);
        assert.equal(requests.length, 4);
        // Restore the synthetic fixture, then show that DB eligibility errors survive the HTTP boundary.
        await db.exec('delete from issued_block_diplomas; update exam_attempts set score=79');
        assert.deepEqual(await call(), { status: 'not_eligible' });
        assert.equal(await count(db), 0);
    }
    finally {
        if (server) {
            server.closeAllConnections();
            await new Promise(resolve => server.close(resolve));
        }
        await db.close();
    }
});
