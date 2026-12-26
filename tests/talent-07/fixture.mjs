// Real route/service/RPC/PostgreSQL. Only verified-session and Supabase transport are doubles.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";
import * as contracts from "../../lib/talent/hiring/contracts.ts";
import * as adapters from "../../lib/talent/hiring/adapters.ts";
import * as domain from "../../lib/talent/assessment/domain.ts";
import * as core from "../../lib/talent/core/index.ts";
import * as documents from "../../lib/talent/assessment/documents.ts";
import * as calendar from "../../lib/talent/assessment/calendar.ts";
import {
  BASELINE_STUB,
  seedSql,
  users,
  ids,
  ORG_A,
  uuid,
} from "../fixtures/talent-foundation.mjs";
const require = createRequire(import.meta.url);
function load(path, dependencies) {
  const code = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", code)(
    (n) => (n in dependencies ? dependencies[n] : require(n)),
    module,
    module.exports,
  );
  return module.exports;
}
export async function fixture() {
  const db = new PGlite();
  const actor = { id: users.recruiterA };
  await db.exec(BASELINE_STUB);
  await db.exec(
    readFileSync(
      "supabase/migrations/20261105090000_talent_foundation.sql",
      "utf8",
    ),
  );
  await db.exec(seedSql());
  await db.exec(readFileSync("scripts/talent-05/schema.sql", "utf8"));
  await db.exec(readFileSync("scripts/talent-07/schema.sql", "utf8"));
  await db.query(
    "insert into public.talent_feature_flags(organization_id,flag,enabled) select $1,unnest(array['talent.core','talent.shortlists','talent.offers','talent.assessments','talent.interviews']),true",
    [ORG_A],
  );
  for (const purpose of ["processing", "sharing_with_client", "assessments"])
    await db.query(
      "insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values($1,$2,$3,true,$4,$5)",
      [ORG_A, ids.candA, purpose, "qa-1", users.candidateA],
    );
  for (const stage of ["screening", "interview", "shortlisted"])
    await db.query(
      "update public.talent_applications set stage=$1 where id=$2",
      [stage, ids.appA],
    );
  const admin = {
    async rpc(name, args) {
      assert.ok(
        [
          "talent07_room_command",
          "talent07_offer_command",
          "talent07_read_offer",
          "talent07_catalog",
        ].includes(name),
      );
      await db.exec("set role service_role");
      try {
        const keys =
          name === "talent07_room_command"
            ? ["p_org", "p_actor", "p_input"]
            : name === "talent07_offer_command"
              ? ["p_org", "p_actor", "p_command"]
              : name === "talent07_catalog"
                ? ["p_org", "p_actor", "p_candidate"]
                : ["p_org", "p_actor", "p_offer", "p_candidate"];
        const r = await db.query(
          `select public.${name}(${keys.map((_, i) => "$" + (i + 1)).join(",")}) as r`,
          keys.map((k) =>
            typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k],
          ),
        );
        return { data: r.rows[0].r, error: null };
      } catch (e) {
        return { data: null, error: { message: e.message } };
      } finally {
        await db.exec("reset role");
      }
    },
    from(table) {
      assert.ok(
        [
          "talent_assessments",
          "talent05_revisions",
          "talent05_runs",
          "talent05_rubrics",
        ].includes(table),
      );
      const filters = [],
        values = [];
      let cols = "*";
      const q = {
        select(c) {
          assert.match(c, /^[a-z_,]+$/);
          cols = c;
          return q;
        },
        eq(k, v) {
          assert.match(k, /^[a-z_]+$/);
          values.push(v);
          filters.push(k + "=$" + values.length);
          return q;
        },
        async single() {
          await db.exec("set role service_role");
          try {
            const r = await db.query(
              `select ${cols} from public.${table} where ${filters.join(" and ")}`,
              values,
            );
            return { data: r.rows[0] ?? null, error: null };
          } catch (e) {
            return { data: null, error: { message: e.message } };
          } finally {
            await db.exec("reset role");
          }
        },
      };
      return q;
    },
  };
  const assessmentServer=load('lib/talent/assessment/server.ts',{
    'server-only':{},'../core/index.ts':core,'./domain.ts':domain,'./documents.ts':documents,'./calendar.ts':calendar,'../hiring/adapters.ts':adapters,
    '../server/authz':{requireTalent:async(org,permission,flag)=>{
      const {rows}=await db.query('select role from talent_private.member_roles where organization_id=$1 and user_id=$2 and active',[org,actor.id]);
      const flags=(await db.query('select flag,enabled from public.talent_feature_flags where organization_id=$1',[org])).rows;
      if(!core.can(rows[0]?.role,permission))throw new core.TalentError('TALENT_FORBIDDEN');
      if(!core.isTalentFeatureEnabled(flag,process.env,flags))throw new core.TalentError('TALENT_DISABLED');
      return {organizationId:org,userId:actor.id,role:rows[0].role,flags};
    }},
    '../../supabase-server':{createServerSupabase:async()=>({from(table){
      assert.equal(table,'talent05_committee');let value;
      const q={insert(v){value=v;return q;},select(c){assert.equal(c,'id');return q;},async single(){
        await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor.id]);await db.exec('set role authenticated');
        try{const keys=Object.keys(value);const r=await db.query(`insert into public.talent05_committee(${keys.join(',')}) values(${keys.map((_,i)=>'$'+(i+1)).join(',')}) returning id`,Object.values(value));return {data:r.rows[0],error:null};}
        catch(e){return {data:null,error:{message:e.message,code:e.code}};}finally{await db.exec('reset role');}
      }};return q;
    }})}
  });
  const server = load("lib/talent/hiring/server.ts", {
    "server-only": {},
    "../../admin": { createAdminSupabase: () => admin },
    "../../supabase-server": {
      getServerUser: async () => ({
        data: { user: actor.id ? { id: actor.id } : null },
      }),
    },
    "./contracts.ts": contracts,
    "./adapters.ts": adapters,
    "../assessment/domain.ts": domain,
    "../assessment/server.ts":assessmentServer,
  });
  const route = load("app/api/talent/[organizationId]/hiring/route.ts", {
    "../../../../../lib/talent/hiring/server.ts": server,
  });
  const roomId = (
    await server.roomCommand(ORG_A, {
      action: "create",
      vacancyId: ids.vacancyA,
    })
  ).roomId;
  for (const userId of [users.ownerA, users.hmA, users.hmA2])
    await server.roomCommand(ORG_A, {
      action: "access",
      roomId,
      userId,
      enabled: true,
    });
  await server.roomCommand(ORG_A, {
    action: "finalist",
    roomId,
    applicationId: ids.appA,
    position: 1,
  });
  const rubric = JSON.parse(
    readFileSync("lib/talent/assessment/official-templates.json", "utf8"),
  )[0];
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    users.recruiterA,
  ]);
  await db.query(
    "insert into public.talent05_rubrics(id,organization_id,program,version,definition,created_by) values($1,$2,$3,$4,$5,$6)",
    [
      uuid(701),
      ORG_A,
      rubric.program,
      rubric.version,
      JSON.stringify(rubric),
      users.recruiterA,
    ],
  );
  await db.query(
    "insert into public.talent05_runs(id,organization_id,application_id,rubric_id,created_by) values($1,$2,$3,$4,$5)",
    [uuid(702), ORG_A, ids.appA, uuid(701), users.recruiterA],
  );
  const review = {
    status: "human_validated",
    recommendation: "Human review",
    observations: rubric.criteria.map((c) => ({
      criterionId: c.id,
      response: "PRIVATE ANSWER",
      notes: "PRIVATE NOTE",
      justification: "Observation",
      score: 3,
      evidenceIds: [],
    })),
  };
  await db.query(
    "insert into public.talent05_revisions(id,organization_id,run_id,version,review,created_by) values($1,$2,$3,1,$4,$5)",
    [uuid(703), ORG_A, uuid(702), JSON.stringify(review), users.recruiterA],
  );
  const sim = JSON.parse(
    readFileSync("tests/fixtures/talent-07/simulation-06.json", "utf8"),
  );
  const artifact = {
    schema: "talent.simulation.evidence.v1",
    organizationId: ORG_A,
    applicationId: ids.appA,
    simulation: sim.simulation,
    review: { ...sim.review, reviewerId: users.recruiterA },
    fingerprints: sim.fingerprints,
    rubric: sim.rubric,
    synthetic: true,
  };
  assert.ok(JSON.stringify(artifact).length <= 8000);
  await db.query(
    "insert into public.talent_assessments(id,organization_id,application_id,author_id,competency,score,notes) values($1,$2,$3,$4,$5,$6,$7)",
    [
      sim.simulation.id,
      ORG_A,
      ids.appA,
      users.recruiterA,
      "simulation:customer_support",
      75,
      JSON.stringify(artifact),
    ],
  );
  actor.id = users.candidateA;
  for (const [source, sourceId] of [
    ["05", uuid(703)],
    ["06", sim.simulation.id],
  ])
    await server.roomCommand(ORG_A, {
      action: "grant",
      roomId,
      applicationId: ids.appA,
      source,
      sourceId,
      expiresAt: "2099-01-01T00:00:00Z",
    });
  actor.id = users.recruiterA;
  await db.query(
    "update public.talent_applications set stage='offer' where id=$1",
    [ids.appA],
  );
  const offerId = uuid(704);
  const terms = {
    salary_cents: 4200000,
    currency: "MXN",
    start_date: "2027-01-01",
    expires_at: "2099-01-01T12:00:00Z",
    conditions: "QA conditions. Human review required.",
    legal_version: "qa-draft-1",
  };
  for (const [index, action] of [
    "revise",
    "review",
    "authorize",
    "publish",
  ].entries()) {
    actor.id = action === "authorize" ? users.ownerA : users.recruiterA;
    await server.offerCommand(ORG_A, {
      offerId,
      applicationId: ids.appA,
      requestId: crypto.randomUUID(),
      expectedVersion: index,
      termsVersion: index === 0 ? 0 : 1,
      action,
      reason: "Explicit human action in QA",
      ...(action === "revise" ? { terms } : {}),
    });
  }
  async function post(input, origin = "http://localhost") {
    const response = await route.POST(
      new Request("http://localhost/api/talent/" + ORG_A + "/hiring", {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }),
      { params: Promise.resolve({ organizationId: ORG_A }) },
    );
    return {
      status: response.status,
      data: await response.json(),
      headers: response.headers,
    };
  }
  return {
    db,
    actor,
    server,
    route,
    post,
    roomId,
    offerId,
    users,
    ids,
    ORG_A,
    close: () => db.close(),
  };
}
