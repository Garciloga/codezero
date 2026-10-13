import { execFileSync } from "node:child_process";

const localHost = value => {
  try {
    const u = new URL(value);
    return u.username === "" && u.password === "" && u.search === "" &&
      u.hash === "" && u.pathname === "/" &&
      u.hostname === "127.0.0.1" && u.protocol === "http:";
  } catch { return false; }
};
export function validateLocalQa({ apiUrl, mailpitUrl, appUrl, env = {} }) {
  const errors = [];
  if (!localHost(apiUrl) || new URL(apiUrl).port !== "54321") errors.push("LOCAL_API_REQUIRED");
  if (!localHost(mailpitUrl) || new URL(mailpitUrl).port !== "54324") errors.push("LOCAL_MAILPIT_REQUIRED");
  if (!localHost(appUrl) || new URL(appUrl).port !== "3000") errors.push("LOCAL_APP_REQUIRED");
  if (env.GARCILOGA_QA_SCOPE !== "isolated-local") errors.push("QA_SCOPE_REQUIRED");
  if (env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_URL !== apiUrl) {
    errors.push("INHERITED_SUPABASE_TARGET");
  }
  if (env.NEXT_PUBLIC_APP_URL && env.NEXT_PUBLIC_APP_URL !== appUrl) {
    errors.push("INHERITED_APP_TARGET");
  }
  const forbidden = [
    ["SUPABASE", "SERVICE", "ROLE", "KEY"].join("_"),
    ["SUPABASE", "SECRET", "KEY"].join("_"),
    ["STRIPE", "SECRET", "KEY"].join("_"),
    ["STRIPE", "LIVE", "SECRET", "KEY"].join("_"),
    "DATABASE_URL", "DIRECT_URL", "SUPABASE_DB_URL"
  ];
  if (forbidden.some(key => Boolean(env[key]))) errors.push("PRIVILEGED_OR_PAYMENT_ENV_PRESENT");
  return { safe_to_run_local_auth_qa: errors.length === 0,
    error_codes: errors, e2e_certified: false, authorized_for_release: false };
}

export function readSupabaseLocalStatus(launch = execFileSync) {
  // Only locally running CLI is consulted. No network calls to hosted Supabase.
  const raw = launch("supabase", ["status", "-o", "env"], {
    encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 15000
  });
  const config = Object.create(null);
  for (const line of raw.split(/\r?\n/)) {
    const match = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (match) config[match[1]] = match[2].replace(/^"|"$/g, "");
  }
  return {
    apiUrl: config.API_URL,
    mailpitUrl: config.MAILPIT_URL || config.INBUCKET_URL || "http://127.0.0.1:54324",
    anonKey: config.ANON_KEY || config.PUBLISHABLE_KEY,
  };
}
