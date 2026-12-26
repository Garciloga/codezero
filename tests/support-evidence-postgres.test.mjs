import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Uses only fictional identities and an embedded PostgreSQL engine. No remote writes.
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const learner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const owner = "00000000-0000-4000-8000-000000000003";

test("support evidence SQL: PostgreSQL, privacy and legacy workflow", { timeout: 90000 }, async (t) => {
  const db = new PGlite();
  async function as(role, actor, callback) {
    await db.exec("begin; set local role " + role + "; set local \"request.jwt.claim.sub\" = '" + actor + "';");
    try {
      const result = await callback();
      await db.exec("commit");
      return result;
    } catch (error) {
      await db.exec("rollback");
      throw error;
    }
  }
  const mutate = (actor, action, ticket, payload) =>
    as("service_role", actor, async () =>
      (await db.query("select public.mutate_support_ticket($1,$2,$3,$4) as id",
        [actor, action, ticket, payload])).rows[0].id
    );
  const count = async () => Number(
    (await db.query("select count(*) as n from public.support_tickets")).rows[0].n
  );
  try {
    await db.exec([
      "create role anon; create role authenticated; create role service_role bypassrls;",
      "create schema auth; create schema storage;",
      "create table auth.users(id uuid primary key);",
      "create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;",
      "create table public.profiles(id uuid primary key,role text,status text);",
      "create table public.admin_audit_log(actor_user_id uuid,action text,target_type text,target_id text,metadata jsonb);",
      "create table storage.buckets(id text primary key,name text not null,public boolean not null default false,file_size_limit bigint,allowed_mime_types text[]);",
      "grant usage on schema public,auth,storage to anon,authenticated,service_role;",
      "insert into auth.users(id) values ('" + learner + "'),('" + other + "'),('" + owner + "');",
      "insert into public.profiles(id,role,status) values ('" + learner + "','student','active'),('" + other + "','student','active'),('" + owner + "','owner','active');",
      "insert into storage.buckets(id,name,public) values('support-ticket-evidence','support-ticket-evidence',true);"
    ].join("\n"));
    await db.exec(read("supabase/migrations/040_add_support_system_s1.sql"));
    await db.exec("grant all on all tables in schema public to service_role;");
    await db.exec("grant all on all sequences in schema public to service_role;");
    await db.exec(read("supabase/migrations/20261007213241_support_atomic_workflow.sql"));
    await db.exec(read("supabase/migrations/20261007225000_support_backend_only_writes.sql"));
    await db.exec(read("supabase/migrations/20261015120000_support_ticket_module_evidence.sql"));

    await t.test("existing public bucket becomes private with file restrictions", async () => {
      const r = (await db.query("select public,file_size_limit,allowed_mime_types from storage.buckets where id='support-ticket-evidence'")).rows[0];
      assert.equal(r.public, false);
      assert.equal(Number(r.file_size_limit), 2097152);
      assert.deepEqual(r.allowed_mime_types, ["image/webp"]);
    });

    let ticket;
    await t.test("ticket works without image; legacy calls retain default module", async () => {
      ticket = await mutate(learner, "create", null, {
        subject: "Synthetic competency issue",
        description: "Fictional issue without a screenshot.",
        category: "tecnico", affected_module: "competencies"
      });
      const r = (await db.query("select affected_module,evidence_path from support_tickets where id=$1", [ticket])).rows[0];
      assert.equal(r.affected_module, "competencies");
      assert.equal(r.evidence_path, null);
      assert.equal(Number((await db.query("select count(*) as n from support_ticket_messages where ticket_id=$1", [ticket])).rows[0].n), 1);
      const legacy = await mutate(learner, "create", null, {
        subject: "Legacy synthetic client", description: "Old clients still work without module fields."
      });
      assert.equal((await db.query("select affected_module from support_tickets where id=$1", [legacy])).rows[0].affected_module, "other");
    });

    await t.test("valid image UUID generates private WebP storage path", async () => {
      const imageId = "00000000-0000-4000-8000-000000000055";
      const id = await mutate(learner, "create", null, {
        subject: "Synthetic screenshot",
        description: "Fictional ticket with evidence.",
        affected_module: "android", evidence_id: imageId
      });
      const r = (await db.query("select evidence_path from support_tickets where id=$1", [id])).rows[0];
      assert.equal(r.evidence_path, learner + "/" + imageId + ".webp");
    });

    await t.test("rejects malformed image IDs and module types without partial writes", async () => {
      for (const invalid of [
        { evidence_id: "../outside" }, { evidence_id: null }, { evidence_id: 123 },
        { evidence_id: "00000000-0000-4000-8000-000000000001/../secret" },
        { affected_module: "" }, { affected_module: null },
        { affected_module: 3 }, { affected_module: "x".repeat(81) }
      ]) {
        const before = await count();
        await assert.rejects(() => mutate(learner, "create", null, {
          subject: "Rejected synthetic ticket",
          description: "This fictional ticket must not persist.", ...invalid
        }));
        assert.equal(await count(), before, "Unexpected ticket survived rejected payload");
      }
    });

    await t.test("ticket RLS isolates identities and clients cannot invoke privileged RPC", async () => {
      const own = await as("authenticated", learner, () => db.query("select id from support_tickets where id=$1", [ticket]));
      const foreign = await as("authenticated", other, () => db.query("select id from support_tickets where id=$1", [ticket]));
      assert.equal(own.rows.length, 1);
      assert.equal(foreign.rows.length, 0);
      await assert.rejects(() => as("authenticated", learner,
        () => db.query("select public.mutate_support_ticket($1,'create',null,'{}')", [learner])));
      await assert.rejects(() => mutate(other, "reply", ticket, { body: "Cannot reply to another user." }));
    });

    await t.test("existing admin update and customer reply preserve history", async () => {
      await mutate(owner, "update", ticket, {
        status: "waiting_user", priority: "high", body: "Please provide synthetic steps."
      });
      assert.equal((await db.query("select status from support_tickets where id=$1", [ticket])).rows[0].status, "waiting_user");
      await mutate(learner, "reply", ticket, { body: "Here are synthetic reproduction steps." });
      assert.equal((await db.query("select status from support_tickets where id=$1", [ticket])).rows[0].status, "open");
      assert.equal(Number((await db.query("select count(*) as n from admin_audit_log")).rows[0].n), 1);
    });
  } finally {
    await db.close();
  }
});
