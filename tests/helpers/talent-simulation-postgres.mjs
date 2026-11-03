import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { loadTs } from "./load-typescript.mjs";
import {
  BASELINE_STUB,
  seedSql,
  users,
  ids,
  ORG_A,
  ORG_B,
} from "../fixtures/talent-foundation.mjs";
import * as core from "../../lib/talent/core/index.ts";

/** Actual foundation migration/RLS on disposable PostgreSQL; baseline and verified session are fixtures. */
export async function simulationPostgres() {
  const db = new PGlite();
  await db.exec(BASELINE_STUB);
  await db.exec(
    readFileSync(
      "supabase/migrations/20261105090000_talent_foundation.sql",
      "utf8",
    ),
  );
  await db.exec(seedSql());
  await db.query(
    `insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values($1,$2,'assessments',true,'fixture-v1',$3)`,
    [ORG_A, ids.candA, users.recruiterA],
  );
  const actor = {
    id: users.recruiterA,
    role: "recruiter",
    organizationId: ORG_A,
  };
  async function as(user, sql, values = []) {
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      user,
    ]);
    await db.exec("set role authenticated");
    try {
      return await db.query(sql, values);
    } finally {
      await db.exec("reset role");
    }
  }
  const tables = new Set([
    "talent_applications",
    "talent_consent_state",
    "talent_assessments",
  ]);
  const client = {
    from(table) {
      if (!tables.has(table)) throw Error("Unexpected table " + table);
      const filters = [],
        values = [];
      let columns = "*";
      const q = {
        select(c) {
          if (!/^[a-z_,]+$/.test(c)) throw Error("Invalid columns");
          columns = c;
          return q;
        },
        eq(k, v) {
          if (!/^[a-z_]+$/.test(k)) throw Error("Invalid filter");
          values.push(v);
          filters.push(k + "=$" + values.length);
          return q;
        },
        async maybeSingle() {
          try {
            return {
              data:
                (
                  await as(
                    actor.id,
                    `select ${columns} from public.${table} where ${filters.join(" and ")}`,
                    values,
                  )
                ).rows[0] ?? null,
              error: null,
            };
          } catch (e) {
            return { data: null, error: { code: e.code, message: e.message } };
          }
        },
        async insert(row) {
          if (table !== "talent_assessments")
            throw Error("Unexpected write " + table);
          const keys = Object.keys(row);
          if (!keys.every((k) => /^[a-z_]+$/.test(k)))
            throw Error("Invalid columns");
          try {
            await as(
              actor.id,
              `insert into public.${table}(${keys.join(",")}) values(${keys.map((_, i) => "$" + (i + 1)).join(",")})`,
              Object.values(row),
            );
            return { error: null };
          } catch (e) {
            return { error: { code: e.code, message: e.message } };
          }
        },
      };
      return q;
    },
  };
  const authz = {
    async requireTalent(org, permission, flag) {
      if (
        org !== actor.organizationId ||
        !["owner", "recruiter", "hiring_manager"].includes(actor.role)
      )
        throw new core.TalentError("TALENT_FORBIDDEN");
      return { organizationId: org, userId: actor.id, role: actor.role };
    },
  };
  const server = loadTs("lib/talent/simulations/server.ts", {
    "../core/index.ts": core,
    "../server/authz.ts": authz,
    "../../supabase-server": { createServerSupabase: async () => client },
  });
  const handler = loadTs("app/api/talent/simulations/route.ts", {
    "../../../../lib/talent/core/index.ts": core,
    "../../../../lib/talent/simulations/server.ts": server,
  });
  return {
    db,
    actor,
    server,
    handler,
    as,
    users,
    ids,
    ORG_A,
    ORG_B,
    close: () => db.close(),
  };
}
