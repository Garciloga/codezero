#!/usr/bin/env node
/**
 * Non-networked preflight for Garciloga's isolated commercial QA.
 * This does not authenticate keys, execute tests, contact vendors or approve release.
 */
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const REF_PATTERN = /^[a-z0-9]{20}$/;
const QA_TARGETS = new Set(["auth", "billing", "enterprise"]);
const PRIVILEGED_URL_VARS = [
  "SUPABASE_DB_URL", "DATABASE_URL", "DIRECT_URL",
  "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY"
];

function checkedOrigin(raw, { allowLocal = false } = {}) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const url = new URL(raw);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash ||
        url.pathname !== "/" ||
        !(url.protocol === "https:" || (allowLocal && local && url.protocol === "http:"))) return null;
    return url.origin;
  } catch { return null; }
}

function checkedSupabaseRef(raw) {
  const origin = checkedOrigin(raw);
  if (!origin) return null;
  const hostname = new URL(origin).hostname;
  const match = /^([a-z0-9]{20})\.supabase\.co$/.exec(hostname);
  return match?.[1] ?? null;
}

/** Error codes only: never return URL credentials, secret values or PII. */
export function inspectCommercialQaEnvironment(env, target) {
  const errors = [];
  if (!QA_TARGETS.has(target)) errors.push("INVALID_QA_TARGET");
  if (env?.GARCILOGA_QA_SCOPE !== "isolated-test") errors.push("ISOLATED_SCOPE_REQUIRED");

  const actualRef = checkedSupabaseRef(env?.NEXT_PUBLIC_SUPABASE_URL);
  const pinnedRef = env?.GARCILOGA_QA_SUPABASE_REF;
  const productionRef = env?.GARCILOGA_PRODUCTION_SUPABASE_REF;
  if (!actualRef) errors.push("NONSTANDARD_QA_SUPABASE_URL");
  if (!REF_PATTERN.test(pinnedRef ?? "") || !REF_PATTERN.test(productionRef ?? "")) {
    errors.push("SUPABASE_REFERENCES_REQUIRED");
  } else {
    if (pinnedRef === productionRef) errors.push("QA_SUPABASE_IS_PRODUCTION");
    if (actualRef && actualRef !== pinnedRef) errors.push("QA_SUPABASE_REF_MISMATCH");
    if (actualRef && actualRef === productionRef) errors.push("PRODUCTION_SUPABASE_URL");
  }

  const app = checkedOrigin(env?.GARCILOGA_QA_APP_URL, { allowLocal: true });
  const pinnedApp = checkedOrigin(env?.GARCILOGA_QA_EXPECTED_APP_ORIGIN, { allowLocal: true });
  const prodApp = checkedOrigin(env?.GARCILOGA_PRODUCTION_APP_ORIGIN);
  if (!app || !pinnedApp || !prodApp) errors.push("APP_ORIGINS_REQUIRED");
  if (app && pinnedApp && app !== pinnedApp) errors.push("QA_APP_ORIGIN_MISMATCH");
  if (app && prodApp && app === prodApp) errors.push("PRODUCTION_APP_URL");
  if (pinnedApp && prodApp && pinnedApp === prodApp) errors.push("QA_APP_IS_PRODUCTION");

  // Tests that carry database-administrator credentials cannot use this preflight.
  // A separate explicitly isolated runner is required for privileged operations.
  if (PRIVILEGED_URL_VARS.some(key => Boolean(env?.[key]))) {
    errors.push("PRIVILEGED_DATABASE_CREDENTIAL_PRESENT");
  }
  if (env?.STRIPE_LIVE_SECRET_KEY || env?.STRIPE_LIVE_WEBHOOK_SECRET) {
    errors.push("STRIPE_LIVE_CONFIGURATION_PRESENT");
  }
  const dedicatedTestKey = env?.["STRIPE_TEST_" + "SECRET_KEY"];
  const genericStripeKey = env?.["STRIPE_" + "SECRET_KEY"];
  const keys = [dedicatedTestKey, genericStripeKey].filter(Boolean);
  if (keys.some(key => typeof key !== "string" || !/^sk_test_[A-Za-z0-9]+$/.test(key))) {
    errors.push("NON_TEST_STRIPE_KEY");
  }
  if ((target === "billing" || target === "enterprise") &&
      (typeof dedicatedTestKey !== "string" ||
       !/^sk_test_[A-Za-z0-9]+$/.test(dedicatedTestKey))) {
    errors.push("STRIPE_TEST_KEY_REQUIRED");
  }
  return {
    target,
    safe_to_start_isolated_qa: errors.length === 0,
    error_codes: [...new Set(errors)],
    e2e_certified: false,
    authorized_for_release: false
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  const target = args.length === 1 && /^--target=(auth|billing|enterprise)$/.test(args[0])
    ? args[0].slice("--target=".length) : "";
  const report = inspectCommercialQaEnvironment(process.env, target);
  // Deliberately never print environment variable values.
  console.log(JSON.stringify(report, null, 2));
  if (!report.safe_to_start_isolated_qa) process.exitCode = 2;
}
