import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  BASELINE_STUB,
  seedSql,
  users,
  ids,
  ORG_A,
  ORG_B,
  uuid,
} from "../tests/fixtures/talent-foundation.mjs";
const db = new PGlite();
let passed = 0;
const ok = (label) => {
  passed++;
  console.log("PASS " + label);
};
async function as(user, fn, role = "authenticated") {
  await db.exec(
    `reset role; select set_config('request.jwt.claim.sub','${user ?? ""}',false); set role ${user ? role : "anon"}`,
  );
  try {
    return await fn();
  } finally {
    await db.exec(
      "reset role;select set_config('request.jwt.claim.sub','',false)",
    );
  }
}
async function count(user, table) {
  return as(user, async () =>
    Number((await db.query(`select count(*)::int n from ${table}`)).rows[0].n),
  );
}
async function reject(p) {
  await assert.rejects(p);
}
try {
  await db.exec(BASELINE_STUB);
  await db.exec(`alter table auth.users add email text, add email_confirmed_at timestamptz;
 grant select on auth.users to service_role; create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated,service_role;grant select,insert,delete on storage.objects to authenticated;`);
  await db.exec(
    readFileSync(
      "supabase/migrations/20261105090000_talent_foundation.sql",
      "utf8",
    ),
  );
  await db.exec(seedSql());
  await db.exec(
    readFileSync("docs/talent/schema-proposals/candidate-portal.sql", "utf8"),
  );
  await db.exec(`insert into talent_feature_flags(organization_id,flag,enabled) values('${ORG_A}','talent.core',true),('${ORG_A}','talent.candidate_portal',true),('${ORG_B}','talent.core',true),('${ORG_B}','talent.candidate_portal',true);
 update auth.users set email=id::text||'@example.test',email_confirmed_at=now();
 update auth.users set email='ana@example.test' where id='${users.candidateA}';
 update auth.users set email='caro@example.test' where id='${users.candidateB}';`);
  await as(
    users.candidateA,
    () =>
      db.query("select talent_candidate_enroll_v1($1,$2,$3)", [
        ORG_A,
        users.candidateA,
        "Ana",
      ]),
    "service_role",
  );
  await as(
    users.candidateB,
    () =>
      db.query("select talent_candidate_enroll_v1($1,$2,$3)", [
        ORG_B,
        users.candidateB,
        "Caro",
      ]),
    "service_role",
  );
  assert.equal(await count(users.candidateA, "talent_candidate_profiles"), 1);
  assert.equal(await count(users.candidateB, "talent_candidate_profiles"), 1);
  assert.equal(await count(users.ownerA, "talent_candidate_profiles"), 0);
  await reject(
    as(users.candidateA, () =>
      db.query("select talent_candidate_enroll_v1($1,$2,$3)", [
        ORG_A,
        users.outsider,
        "Evil",
      ]),
    ),
  );
  await reject(
    as(null, () => db.query("select * from talent_candidate_profiles")),
  );
  ok(
    "enrolment service-only; own profiles isolated from candidates, recruiters and anon",
  );
  await db.exec(
    `update auth.users set email_confirmed_at=null where id='${users.outsider}'`,
  );
  await reject(
    as(
      users.outsider,
      () =>
        db.query("select talent_candidate_enroll_v1($1,$2,$3)", [
          ORG_A,
          users.outsider,
          "Unconfirmed",
        ]),
      "service_role",
    ),
  );
  ok("unconfirmed email cannot enrol");
  await reject(
    as(users.candidateA, () =>
      db.query(
        `update talent_candidate_profiles set candidate_id='${ids.candA2}'`,
      ),
    ),
  );
  await as(users.candidateA, () =>
    db.query(
      `update talent_candidate_profiles set headline='Backend',skills=array['SQL']`,
    ),
  );
  assert.equal(
    (
      await as(users.candidateA, () =>
        db.query("select headline from talent_candidate_profiles"),
      )
    ).rows[0].headline,
    "Backend",
  );
  await as(users.candidateA, () =>
    db.query(
      `select talent_candidate_profile_save_v1('${ORG_A}','${ids.candA}','Ana Rectificada','Backend',array['SQL'],'[]')`,
    ),
  );
  assert.equal(
    (
      await as(users.candidateA, () =>
        db.query(
          `select full_name from talent_candidates where id='${ids.candA}'`,
        ),
      )
    ).rows[0].full_name,
    "Ana Rectificada",
  );
  await reject(
    as(users.candidateA, () =>
      db.query(
        `update talent_candidates set email='stolen@example.test' where id='${ids.candA}'`,
      ),
    ),
  );
  ok(
    "profile rectification persists atomically; ownership and verified email cannot change",
  );
  await db.exec(
    `insert into talent_candidate_vacancies(organization_id,vacancy_id,title,description,published) values('${ORG_A}','${ids.vacancyA}','Backend','Published role',true),('${ORG_A}','${ids.vacancyA2}','Data','Not published',false),('${ORG_B}','${ids.vacancyB}','Other org','Other',true)`,
  );
  assert.equal(await count(users.candidateA, "talent_candidate_vacancies"), 1);
  await reject(
    as(users.candidateA, () =>
      db.query(
        `insert into talent_applications(organization_id,candidate_id,vacancy_id,created_by) values('${ORG_A}','${ids.candA}','${ids.vacancyA2}','${users.candidateA}')`,
      ),
    ),
  );
  await reject(
    as(users.candidateA, () =>
      db.query(
        `select talent_candidate_apply_v1('${ORG_A}','${ids.candA}','${ids.vacancyA2}')`,
      ),
    ),
  );
  assert.equal(
    (
      await as(users.candidateA, () =>
        db.query(
          `select count(*)::int n from talent_consents where purpose='sharing_with_client'`,
        ),
      )
    ).rows[0].n,
    0,
  );
  await reject(
    as(users.candidateA, () =>
      db.query(
        `select talent_candidate_apply_v1('${ORG_B}','${ids.candB}','${ids.vacancyB}')`,
      ),
    ),
  );
  ok(
    "unpublished and foreign vacancies rejected; consent transaction rolls back",
  );
  // Free the fixture vacancy and exercise the real candidate submission path.
  await db.exec(
    `update talent_applications set stage='withdrawn' where id='${ids.appA}'`,
  );
  const applied = await as(users.candidateA, () =>
    db.query(
      `select talent_candidate_apply_v1('${ORG_A}','${ids.candA}','${ids.vacancyA}') id`,
    ),
  );
  const app = applied.rows[0].id;
  await reject(
    as(users.candidateA, () =>
      db.query(
        `select talent_candidate_apply_v1('${ORG_A}','${ids.candA}','${ids.vacancyA}')`,
      ),
    ),
  );
  assert.equal(
    (
      await as(users.candidateA, () =>
        db.query(`select stage from talent_applications where id='${app}'`),
      )
    ).rows[0].stage,
    "sourced",
  );
  await reject(
    as(users.candidateA, () =>
      db.query(
        `update talent_applications set stage='offer' where id='${app}'`,
      ),
    ),
  );
  await as(users.candidateA, () =>
    db.query(
      `update talent_applications set stage='withdrawn' where id='${app}'`,
    ),
  );
  ok(
    "application persists, duplicate rejected, candidate can withdraw but cannot advance stage",
  );
  await db.exec(
    `update talent_vacancies set status='on_hold' where id='${ids.vacancyA}'`,
  );
  await reject(
    as(users.candidateA, () =>
      db.query(
        `select talent_candidate_apply_v1('${ORG_A}','${ids.candA}','${ids.vacancyA}')`,
      ),
    ),
  );
  ok("closed vacancy cannot accept applications");
  await as(users.candidateA, () =>
    db.query(
      `insert into talent_candidate_preferences(organization_id,candidate_id,scope,granted) values('${ORG_A}','${ids.candA}','academy',true),('${ORG_A}','${ids.candA}','academy',false)`,
    ),
  );
  await reject(
    as(users.candidateA, () =>
      db.query(
        `insert into talent_candidate_preferences(organization_id,candidate_id,scope,granted) values('${ORG_B}','${ids.candB}','academy',true)`,
      ),
    ),
  );
  await reject(
    as(users.candidateA, () =>
      db.query(`update talent_candidate_preferences set granted=true`),
    ),
  );
  assert.equal(await count(users.ownerA, "talent_candidate_preferences"), 0);
  ok(
    "integration consent append-only, candidate-owned, invisible to recruiters",
  );
  const path = `${ORG_A}/${users.candidateA}/cv.pdf`;
  await as(users.candidateA, () =>
    db.query(
      `insert into storage.objects(bucket_id,name) values('talent-candidate-private',$1)`,
      [path],
    ),
  );
  assert.equal(await count(users.candidateB, "storage.objects"), 0);
  assert.equal(await count(users.ownerA, "storage.objects"), 0);
  await reject(
    as(users.candidateA, () =>
      db.query(
        `insert into storage.objects(bucket_id,name) values('talent-candidate-private',$1)`,
        [`${ORG_B}/${users.candidateB}/evil.pdf`],
      ),
    ),
  );
  ok("private storage isolates tenants, candidates and recruiters");
  await db.exec(
    `insert into talent_candidate_tasks(id,organization_id,application_id,title,instructions,due_at) values('${uuid(900)}','${ORG_A}','${ids.appA}','Case','Public instructions',now()+interval '1 day'),('${uuid(901)}','${ORG_A}','${ids.appA2}','Foreign case','No',null)`,
  );
  assert.equal(await count(users.candidateA, "talent_candidate_tasks"), 1);
  await reject(
    as(users.candidateA, () =>
      db.query(
        `insert into talent_candidate_submissions(organization_id,candidate_id,task_id,response) values('${ORG_A}','${ids.candA}','${uuid(901)}','Spoof')`,
      ),
    ),
  );
  await as(users.candidateA, () =>
    db.query(
      `insert into talent_candidate_documents(id,organization_id,candidate_id,name,kind,storage_path,size_bytes) values('${uuid(903)}','${ORG_A}','${ids.candA}','Case.pdf','work_sample','${path}',100)`,
    ),
  );
  // Reopen fixture via privileged setup only, then submit once.
  await db.exec(
    `alter table talent_applications disable trigger talent_applications_guard;update talent_applications set stage='assessment',version=version+1 where id='${ids.appA}';alter table talent_applications enable trigger talent_applications_guard;`,
  );
  await as(users.candidateA, () =>
    db.query(
      `insert into talent_candidate_submissions(organization_id,candidate_id,task_id,response,document_id,document_path) values('${ORG_A}','${ids.candA}','${uuid(900)}','My solution','${uuid(903)}','${path}')`,
    ),
  );
  await reject(
    as(users.candidateA, () =>
      db.query(
        `insert into talent_candidate_submissions(organization_id,candidate_id,task_id,response) values('${ORG_A}','${ids.candA}','${uuid(900)}','Duplicate')`,
      ),
    ),
  );
  await db.exec(
    `insert into talent_candidate_tasks(id,organization_id,application_id,title,instructions,due_at) values('${uuid(902)}','${ORG_A}','${ids.appA}','Expired','No',now()-interval '1 day')`,
  );
  await reject(
    as(users.candidateA, () =>
      db.query(
        `insert into talent_candidate_submissions(organization_id,candidate_id,task_id,response) values('${ORG_A}','${ids.candA}','${uuid(902)}','Late')`,
      ),
    ),
  );
  assert.equal(
    await count(users.ownerA, "storage.objects"),
    1,
    "explicitly delivered file readable by vacancy reviewer",
  );
  assert.equal(await count(users.candidateB, "storage.objects"), 0);
  assert.equal(await count(users.ownerB, "talent_candidate_submissions"), 0);
  await as(users.candidateA, () =>
    db.query(`delete from storage.objects where name=$1`, [path]),
  );
  assert.equal(
    await count(users.candidateA, "storage.objects"),
    1,
    "delivered file cannot be deleted",
  );
  await reject(
    as(users.candidateA, () =>
      db.query(
        `delete from talent_candidate_documents where id='${uuid(903)}'`,
      ),
    ),
  );
  assert.equal(await count(users.candidateA, "talent_assessments"), 0);
  ok(
    "case submission persists; foreign, duplicate and expired cases rejected; internal assessments invisible",
  );
  await db.exec(
    `update talent_feature_flags set enabled=false where organization_id='${ORG_A}' and flag='talent.candidate_portal'`,
  );
  assert.equal(await count(users.candidateA, "talent_candidate_profiles"), 0);
  assert.equal(await count(users.candidateA, "storage.objects"), 0);
  ok("database kill switch revokes profile and document access");
  const noRls = await db.query(
    `select relname from pg_class where relname like 'talent_candidate_%' and relkind='r' and not relrowsecurity`,
  );
  assert.deepEqual(noRls.rows, []);
  console.log(
    `${passed} candidate DB scenarios passed (disposable PGlite; not production certification).`,
  );
} finally {
  await db.close();
}
