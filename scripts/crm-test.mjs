/**
 * Isolated CRM test runner, intentionally does not modify global npm scripts.
 * Usage from repository root: node scripts/crm-test.mjs
 * Optionally add --database to run the disposable PGlite integration gate.
 *
 * Requires a locally installed Node 22+ runtime and project dependencies.
 * Never makes network calls or connects to any Supabase project.
 */
import { spawnSync } from "node:child_process";

const tests = [
  "tests/crm-core.test.mjs",
  "tests/crm-reports.test.mjs",
  "tests/crm-health.test.mjs",
  "tests/crm-forecast.test.mjs",
  "tests/crm-migrations-contract.test.mjs",
  "tests/crm-schema-contract.test.mjs",
  "tests/crm-pagination-contract.test.mjs",
  "tests/crm-search.test.mjs",
  "tests/crm-lead-details.test.mjs",
  "tests/crm-pipeline.test.mjs",
  "tests/crm-sqlstate.test.mjs",
  "tests/crm-audit.test.mjs",
];

const major = Number(process.versions.node.split(".")[0]);
if (!Number.isInteger(major) || major < 22) {
  console.error("CRM_TEST_REQUIRES_NODE_22_OR_NEWER");
  process.exitCode=2;
} else {
  const database = process.argv.slice(2).includes("--database");
  const unexpected = process.argv.slice(2).filter(x=>x!=="--database");
  if (unexpected.length) {
    console.error("CRM_TEST_UNKNOWN_FLAGS: "+unexpected.join(" "));
    process.exitCode=2;
  } else {
    const run = args=>spawnSync(process.execPath,args,{
      cwd:process.cwd(),
      env:{...process.env,
        // Never permit CRM test process to point at remote Supabase.
        NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:54321",
        CODEZERO_ENVIRONMENT:"sandbox",
        CODEZERO_SANDBOX_PROJECT_REF:"local",
        VERCEL_ENV:"test",
        CODEZERO_WORKSPACE_PRODUCTION:"0",
      },
      stdio:"inherit",
    });
    const unit = run(["--experimental-strip-types","--test",...tests]);
    if (unit.error) throw unit.error;
    if (unit.status!==0) {
      process.exitCode=unit.status??1;
    } else if (database) {
      const db = run(["scripts/crm-db-check.mjs"]);
      if(db.error) throw db.error;
      process.exitCode=db.status??1;
    }
  }
}
