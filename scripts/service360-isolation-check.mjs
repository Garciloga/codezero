import { execFile, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { handleExternalDelivery } from "../lib/service360/external-delivery.ts";
import { handleExternalIngress } from "../lib/service360/external-ingress.ts";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const migrations = "supabase/migrations/";
const commercial = read(migrations + "20261107090000_commercial_modules_entitlements.sql");
const internal = read(migrations + "20261108130000_platform_internal_owner_unrestricted.sql");
const org = read(migrations + "20261007170319_production_workspace_activation.sql");

function definition(source, start) {
  const offset = source.toLowerCase().indexOf(start.toLowerCase());
  if (offset < 0) throw new Error(`Missing dependency: ${start}`);
  const rest = source.slice(offset);
  const body = start.startsWith("create table") ? null : /\bas\s+(\$(?:function)?\$)/i.exec(rest);
  const closing = start.startsWith("create table") ? "\n);" : body ? body[1] + ";" : null;
  const closeAt = closing ? rest.indexOf(closing, body ? body.index + body[0].length : 0) : -1;
  const end = closeAt < 0 ? 0 : closeAt + closing.length;
  if (end < 4) throw new Error(`Incomplete dependency: ${start}`);
  return rest.slice(0, end);
}

const bootstrap = [
  "create role anon; create role authenticated; create role service_role; create schema auth; create schema codezero_private;",
  "create table auth.users(id uuid primary key, email_confirmed_at timestamptz);",
  "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;",
  "grant usage on schema auth, codezero_private to authenticated;",
  "create table public.profiles(id uuid primary key, status text not null, role text not null);",
  definition(org, "create table public.organizations"),
  definition(org, "create table public.organization_memberships"),
  definition(commercial, "create table public.organization_module_entitlements"),
  definition(commercial, "create table public.organization_module_seats"),
  "create table public.platform_internal_organizations(organization_id uuid primary key, internal_key text, enabled boolean, platform_owner_id uuid);",
  definition(commercial, "create function codezero_private.commercial_audit_immutable"),
  definition(commercial, "create function codezero_private.commercial_member"),
  definition(commercial, "create function codezero_private.commercial_admin"),
  definition(internal, "create or replace function codezero_private.platform_internal_org"),
  definition(internal, "create or replace function codezero_private.org_module_access"),
  ...Array.from({ length: 6 }, (_, index) =>
    `insert into auth.users(id) values ('20000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}');`),
].join("\n");

const name = `service360-qa-${randomUUID().slice(0, 12)}`;
function docker(args, input) {
  const result = spawnSync("docker", args, { input, encoding: "utf8", timeout: 60000 });
  if (result.status !== 0) throw new Error(result.stderr || result.error?.message || `Docker failed: ${result.status}`);
  return result.stdout;
}

let started = false;
try {
  docker(["run", "--detach", "--rm", "--network", "none", "--name", name,
    "--env", "POSTGRES_HOST_AUTH_METHOD=trust", "postgres:17-alpine"]);
  started = true;
  docker(["exec", name, "sh", "-ec", "for i in $(seq 1 60); do pg_isready -h 127.0.0.1 -U postgres && exit 0; sleep 0.5; done; exit 1"]);
  const result = docker(["exec", "-i", name, "psql", "-h", "127.0.0.1", "-U", "postgres", "-X", "-v", "ON_ERROR_STOP=1"], [
    bootstrap,
    read(migrations + "034_add_api_rate_limits.sql"),
    read(migrations + "20261202233422_service360_foundation.sql"),
    read(migrations + "20261203001103_service360_external_channel.sql"),
    read(migrations + "20261203001813_service360_external_deliveries.sql"),
    read("tests/sql/service360-isolation.sql"),
  ].join("\n"));
  if (!result.trimEnd().endsWith("ROLLBACK")) throw new Error("The isolation suite did not reach rollback.");
  console.log("PASS Service 360°: schema, ticket revisions, audit, tenant boundaries, roles, license, seats, SLA, write quotas and anonymous access.");
  const psql = ["exec", "-i", name, "psql", "-h", "127.0.0.1", "-U", "postgres", "-X", "-v", "ON_ERROR_STOP=1"];
  docker(psql, read("tests/sql/service360-external-ingress.sql"));
  docker(psql, read("tests/sql/service360-external-deliveries.sql"));
  console.log("PASS Service 360° delivery: idempotent enqueue, scoped leases, retry timing, terminal state and audited acknowledgements.");

  const deliver = promisify(execFile);
  const concurrent = await Promise.all(Array.from({ length: 8 }, async () => {
    const { stdout } = await deliver("docker", [...psql, "-qAt", "-c", `
      set role service_role;
      select public.service360_receive_external('32000000-0000-4000-8000-000000000001',
        repeat('e',64),'concurrent-event','concurrent-thread','Subject','Body');
    `], { timeout: 20000 });
    return JSON.parse(stdout);
  }));
  if (concurrent.filter(({ status }) => status === "accepted").length !== 1 ||
      concurrent.filter(({ status }) => status === "duplicate").length !== 7 ||
      new Set(concurrent.map(({ ticketId }) => ticketId)).size !== 1) {
    throw new Error("Concurrent ingress did not converge on a single ticket and event.");
  }
  console.log("PASS Service 360° external ingress: credential scope, rotation, revocation, licensing, quota and eight concurrent retries.");
  const channelId = "32000000-0000-4000-8000-000000000001";
  const token = "s360_" + "f".repeat(64);
  const digest = createHash("sha256").update(token).digest("hex");
  docker(psql, `update public.service360_external_channels set credential_digest = '${digest}' where id = '${channelId}';`);
  function integrationRequest() {
    return new Request("https://service360.example.test/events", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ eventId: "transport-event", threadId: "transport-thread", subject: "Request", body: "Incoming message" }),
    });
  }
  async function postgresIngress(delivery) {
    const encoded = Buffer.from(JSON.stringify(delivery)).toString("base64");
    return JSON.parse(docker([...psql, "-qAt"], `
      set role service_role;
      with request as (select convert_from(decode('${encoded}','base64'),'UTF8')::jsonb as payload)
      select public.service360_receive_external((payload->>'channelId')::uuid,payload->>'digest',payload->>'eventId',
        payload->>'threadId',payload->>'subject',payload->>'body') from request;
    `));
  }
  const first = await handleExternalIngress(integrationRequest(), channelId, postgresIngress);
  const replay = await handleExternalIngress(integrationRequest(), channelId, postgresIngress);
  const [accepted, duplicate] = await Promise.all([first.json(), replay.json()]);
  if (first.status !== 201 || replay.status !== 200 || accepted.ticketId !== duplicate.ticketId) {
    throw new Error("HTTP ingress and PostgreSQL did not preserve retry semantics.");
  }
  console.log("PASS Service 360° integration: HTTP bearer and payload validation through PostgreSQL persistence.");
  if (!/^[0-9a-f-]{36}$/.test(accepted.ticketId)) throw new Error("Invalid fixture ticket identifier.");
  docker(psql, `
    set role authenticated;
    select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
    select public.service360_enqueue_reply('30000000-0000-4000-8000-000000000001','${accepted.ticketId}',
      '42000000-0000-4000-8000-000000000007','Reply from admin');
  `);
  function deliveryRequest(body) {
    return new Request("https://service360.example.test/deliveries", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  }
  async function postgresDelivery(channelId, digest, command) {
    const encoded = Buffer.from(JSON.stringify({ channelId, digest, ...command })).toString("base64");
    return JSON.parse(docker([...psql, "-qAt"], `
      set role service_role;
      with request as (select convert_from(decode('${encoded}','base64'),'UTF8')::jsonb as payload)
      select public.service360_external_delivery((payload->>'channelId')::uuid,payload->>'digest',payload->>'action',
        (payload->>'deliveryId')::uuid,(payload->>'leaseToken')::uuid,payload->>'outcome') from request;
    `));
  }
  const leased = await handleExternalDelivery(deliveryRequest({ action: "claim" }), channelId, postgresDelivery);
  const delivery = await leased.json();
  const ack = { action: "ack", deliveryId: delivery.deliveryId, leaseToken: delivery.leaseToken, outcome: "sent" };
  const confirmation = await handleExternalDelivery(deliveryRequest(ack), channelId, postgresDelivery);
  const repeated = await handleExternalDelivery(deliveryRequest(ack), channelId, postgresDelivery);
  if (leased.status !== 200 || delivery.threadId !== "transport-thread" || delivery.body !== "Reply from admin" ||
      (await confirmation.json()).status !== "acknowledged" || (await repeated.json()).status !== "duplicate") {
    throw new Error("Provider HTTP delivery did not preserve the leased reply or acknowledgement.");
  }
  console.log("PASS Service 360° integration: outbound reply lease and acknowledgement through PostgreSQL persistence.");



} finally {
  if (started) docker(["rm", "--force", name]);
}
