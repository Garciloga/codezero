import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

// Reproduce the two live policies before testing the draft in isolated PostgreSQL.
// No production DB connections, user records, tokens, or service secrets.
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
const sql = readFileSync(new URL('../docs/operations/drafts/20261011_merge_submission_read_policies.sql', import.meta.url),'utf8');

test('submission_read migration preserves owner, manager, reviewer, outsider and archived denials', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role authenticated;
      create schema auth;
      create schema account_security;
      create schema codezero_private;
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create function account_security.account_not_archived() returns boolean language sql stable as
        $$ select coalesce(current_setting('app.account_enabled',true),'true')::boolean $$;
      create table public.learning_practice_submissions (
        id uuid primary key, user_id uuid not null, organization_id uuid
      );
      create table public.learning_project_review_participants (
        submission_id uuid not null, user_id uuid not null
      );
      create table codezero_private.organization_access (
        organization_id uuid not null, target_id uuid not null, viewer_id uuid not null
      );
      insert into public.learning_practice_submissions values
        ('${id(11)}','${id(1)}','${id(101)}'),
        ('${id(12)}','${id(4)}','${id(102)}');
      insert into codezero_private.organization_access values
        ('${id(101)}','${id(1)}','${id(2)}');
      insert into public.learning_project_review_participants values
        ('${id(12)}','${id(3)}');
      alter table public.learning_practice_submissions enable row level security;
      grant usage on schema public,auth,account_security,codezero_private to authenticated;
      grant select on public.learning_practice_submissions,
        public.learning_project_review_participants,
        codezero_private.organization_access to authenticated;
      create policy account_not_archived on public.learning_practice_submissions
        as restrictive for all to authenticated
        using ((select account_security.account_not_archived()))
        with check ((select account_security.account_not_archived()));
      create policy training_submission_read on public.learning_practice_submissions
        as permissive for select to authenticated
        using (user_id = (select auth.uid()) or exists (
          select 1 from codezero_private.organization_access a
          where a.organization_id = learning_practice_submissions.organization_id
            and a.target_id = learning_practice_submissions.user_id
            and a.viewer_id = (select auth.uid())
        ));
      create policy project_delegated_submission_read on public.learning_practice_submissions
        as permissive for select to authenticated
        using (exists (
          select 1 from public.learning_project_review_participants p
          where p.submission_id = learning_practice_submissions.id
            and p.user_id = (select auth.uid())
        ));
    `);
    const visible = async (user, enabled=true) => {
      await db.exec('begin');
      try {
        await db.exec("set local role authenticated");
        await db.exec("set local request.jwt.claim.sub = '"+id(user)+"'");
        await db.exec("set local app.account_enabled = '"+String(enabled)+"'");
        const r=await db.query('select id from public.learning_practice_submissions order by id');
        return r.rows.map(row=>row.id);
      } finally {
        await db.exec('rollback');
      }
    };
    const users=[1,2,3,4,5];
    const before=[];
    for(const user of users) before.push(await visible(user));
    assert.deepEqual(before,[[id(11)],[id(11)],[id(12)],[id(12)],[]]);
    assert.deepEqual(await visible(1,false),[],'restrictive archived account policy still enforced before');
    await db.exec(sql);
    const after=[];
    for(const user of users) after.push(await visible(user));
    assert.deepEqual(after,before,'consolidation must preserve exact effective read access');
    assert.deepEqual(await visible(1,false),[],'archived account remains blocked after');
    const names=(await db.query(`select policyname from pg_policies
      where schemaname='public' and tablename='learning_practice_submissions'
      order by policyname`)).rows.map(row=>row.policyname);
    assert.deepEqual(names,['account_not_archived','submission_read']);
    // Removing a delegated grant must revoke access immediately without exposing the other tenant.
    await db.query('delete from codezero_private.organization_access where viewer_id=$1',[id(2)]);
    assert.deepEqual(await visible(2),[],'revoked manager cannot read an earlier report');
    assert.deepEqual(await visible(4),[id(12)],'other tenant employee retains only their own report');
    await db.query('delete from public.learning_project_review_participants where user_id=$1',[id(3)]);
    assert.deepEqual(await visible(3),[],'revoked academic reviewer cannot read a previous submission');
    assert.deepEqual(await visible(5),[],'outsider never receives delegated access');
    assert.match(sql,/SUBMISSION_READ_POLICY_DRIFT/);
    assert.doesNotMatch(sql,/\b(GRANT|REVOKE|DISABLE ROW LEVEL SECURITY)\b/i);
  }finally {
    await db.close();
  }
});
