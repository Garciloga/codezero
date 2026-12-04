import { execFile, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { handleExternalDelivery } from "../lib/service360/external-delivery.ts";
import { handleExternalIngress } from "../lib/service360/external-ingress.ts";
import { handleWhatsAppWebhook, parseWhatsAppConfig, whatsAppChannelDigest } from "../lib/service360/whatsapp.ts";
import { handleResendServiceWebhook, parseResendConfig, resendEventRpc } from "../lib/service360/resend.ts";
import { sendNextResendReply } from "../lib/service360/resend-send.ts";
import { sendNextWhatsAppReply } from "../lib/service360/whatsapp-send.ts";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const migrations = "supabase/migrations/";
const commercial = read(migrations + "20261107090000_commercial_modules_entitlements.sql");
const internal = read(migrations + "20261108130000_platform_internal_owner_unrestricted.sql");
const crm = read(migrations + "20261021120000_operations_crm_seats_retention_beta.sql");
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
  "create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);",
  "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;",
  "grant usage on schema auth, codezero_private to authenticated;",
  "create table public.profiles(id uuid primary key, status text not null, role text not null);",
  definition(org, "create table public.organizations"),
  definition(org, "create table public.organization_memberships"),
  definition(crm, "create table public.crm_accounts"),
  "alter table public.crm_accounts enable row level security; revoke all on public.crm_accounts from public, anon, authenticated;",
  definition(commercial, "create table public.commercial_modules"),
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
    read("tests/sql/service360-workforce-source.sql"),
    read(migrations + "034_add_api_rate_limits.sql"),
    read(migrations + "20261202233422_service360_foundation.sql"),
    read(migrations + "20261203001103_service360_external_channel.sql"),
    read(migrations + "20261203001813_service360_external_deliveries.sql"),
    read(migrations + "20261203011234_service360_whatsapp.sql"),
    read(migrations + "20261203013019_service360_resend.sql"),
    read(migrations + "20261203061250_service360_web_channels.sql"),
    read(migrations + "20261203062831_service360_customer_directory.sql"),
    read(migrations + "20261203072258_service360_customer_follow_up.sql"),
    read(migrations + "20261203080115_service360_ticket_routing.sql"),
    read(migrations + "20261203082558_service360_quality_reviews.sql"),
    read(migrations + "20261203082603_service360_routing_eligibility.sql"),
    read(migrations + "20261203125958_service360_workforce_availability.sql"),
    read(migrations + "20261203140500_service360_time_off_availability.sql"),
    read(migrations + "20261203162500_service360_response_metrics.sql"),
    read(migrations + "20261203173446_service360_customer_portal.sql"),
    read(migrations + "20261203174000_service360_response_comparison.sql"),
    read(migrations + "20261203192923_service360_portal_brand.sql"),
    read(migrations + "20261203193500_service360_metrics_history.sql"),
    read(migrations + "20261203212406_service360_portal_knowledge.sql"),
    read(migrations + "20261203212900_service360_sla_metrics.sql"),
    read(migrations + "20261203213437_service360_portal_article_search.sql"),
    read(migrations + "20261203214000_service360_sla_alerts.sql"),
    read(migrations + "20261203225259_service360_portal_documents.sql"),
    read(migrations + "20261203230000_service360_sla_escalation.sql"),
    read(migrations + "20261204025427_service360_training_assignments.sql"),
    read(migrations + "20261204030000_service360_automation.sql"),
    read(migrations + "20261204130059_service360_web_brand_theme.sql"),
    read(migrations + "20261204131000_service360_sla_automation.sql"),
    read(migrations + "20261204140557_service360_workforce_demand.sql"),
    read(migrations + "20261204140600_service360_quality_approval.sql"),
    read(migrations + "20261204140830_service360_contract_catalog.sql"),
    read(migrations + "20261204140929_service360_staff_knowledge.sql"),
    read(migrations + "20261204141116_service360_ticket_category.sql"),
    read(migrations + "20261204142000_service360_calls.sql"),
    read(migrations + "20261204142100_service360_twilio.sql"),
    read(migrations + "20261204143000_service360_csat.sql"),
    read("tests/sql/service360-isolation.sql"),
  ].join("\n"));
  if (!result.trimEnd().endsWith("ROLLBACK")) throw new Error("The isolation suite did not reach rollback.");
  console.log("PASS Service 360°: schema, ticket revisions, audit, tenant boundaries, roles, license, seats, SLA, write quotas and anonymous access.");
  const psql = ["exec", "-i", name, "psql", "-h", "127.0.0.1", "-U", "postgres", "-X", "-v", "ON_ERROR_STOP=1"];
  docker(psql, read("tests/sql/service360-external-ingress.sql"));
  docker(psql, read("tests/sql/service360-external-deliveries.sql"));
  docker(psql, read("tests/sql/service360-whatsapp.sql"));
  docker(psql, read("tests/sql/service360-resend.sql"));
  docker(psql, read("tests/sql/service360-web.sql"));
  docker(psql, read("tests/sql/service360-customer-portal.sql"));
  docker(psql, read("tests/sql/service360-csat.sql"));
  console.log("PASS Service 360° CSAT: verified customer scope, one immutable rating, channel/brand cohort and audit.");
  docker(psql, read("tests/sql/service360-calls.sql"));
  console.log("PASS Service 360° calls: organization scope, permissions, valid dispositions and immutable deduplicated audit.");
  docker(psql, read("tests/sql/service360-twilio.sql"));
  console.log("PASS Service 360° Twilio: dedicated channel, signed-transport role boundary, repeat protection and no text replies.");
  docker(psql, read("tests/sql/service360-nara-evidence.sql"));
  console.log("PASS Service 360° Nara: published evidence scoped to organization, ticket and writer without enqueuing replies.");
  docker(psql, read("tests/sql/service360-customers.sql"));
  docker(psql, read("tests/sql/service360-customer-follow-up.sql"));
  docker(psql, read("tests/sql/service360-routing.sql"));
  docker(psql, read("tests/sql/service360-quality-reviews.sql"));
  console.log("PASS Service 360° quality: weighted scoring, authorization, stale revisions and immutable one-time reviews.");
  docker(psql, read("tests/sql/service360-routing-eligibility.sql"));
  docker(psql, read("tests/sql/service360-workforce-availability.sql"));
  console.log("PASS Service 360° workforce: scoped shifts, breaks, verified presence, entitlement loss and private source data.");
  docker(psql, read("tests/sql/service360-time-off-availability.sql"));
  docker(psql, read("tests/sql/service360-response-metrics.sql"));
  docker(psql, read("tests/sql/service360-sla-metrics.sql"));
  docker(psql, read("tests/sql/service360-sla-alerts.sql"));
  docker(psql, read("tests/sql/service360-sla-escalation.sql"));
  docker(psql, read("tests/sql/service360-automation.sql"));
  docker(psql, read("tests/sql/service360-sla-automation.sql"));
  console.log("PASS Service 360° SLA automation: deadline windows, tenant scope, rules, audit and retry safety.");
  console.log("PASS Service 360° automation: dry-run, drafting, activation, precedence, audit and tenant isolation.");
  console.log("PASS Service 360° SLA escalation: rules, supervisor routing, grace periods, audit and organization boundaries.");
  console.log("PASS Service 360° SLA alerts: thresholds, deduplication, permission, history and license boundaries.");
  console.log("PASS Service 360° SLA reporting: deadline cohorts, reopenings, expired tickets, filters and tenant isolation.");
  console.log("PASS Service 360° metrics: observed sends and resolutions, comparable cohorts, channel and brand filters, empty denominators and tenant isolation.");
  console.log("PASS Service 360° Time Off: licensed opt-in, approved calendar and partial intervals, tenant isolation, assignment and data minimization.");
  console.log("PASS Service 360° routing eligibility: department, all skills, language overrides and safe queue ordering.");
  console.log("PASS Service 360° routing: opt-in, availability, active load, queue priority, tenant boundaries and audit.");
  console.log("PASS Service 360° customer follow-up: assignment permissions, commitment lifecycle, revision checks and isolated audit.");
  console.log("PASS Service 360° customers: tenant permissions, version checks, contact deduplication, ticket history and consented Harkat aggregates.");
  console.log("PASS Service 360° web: configuration, private transcripts, response state and revocation.");
  console.log("PASS Service 360° Resend: isolated aliases, RFC threading, idempotence, ordered receipts and sender suppression.");
  console.log("PASS Service 360° WhatsApp: isolated routing, replay, send window, reservation fencing and receipt order.");
  console.log("PASS Service 360° delivery: idempotent enqueue, scoped leases, retry timing, terminal state and audited acknowledgements.");

  const deliver = promisify(execFile);
  const slaAlertRuns = await Promise.all(Array.from({ length: 8 }, () => deliver("docker", [...psql, "-qAt", "-c",
    "select codezero_private.service360_emit_sla_alerts('37000000-0000-4000-8000-000000000002');"
  ], { timeout: 20000 })));
  const slaAlertReceipts = docker([...psql, "-qAt"], `
    select count(*) from public.service360_audit where organization_id='37000000-0000-4000-8000-000000000002'
      and entity='service360_sla_alert' and ticket_id='37100000-0000-4000-8000-000000000002';
  `).trim();
  if (slaAlertReceipts !== "1" || slaAlertRuns.reduce((sum, run) => sum + Number(run.stdout.trim()), 0) !== 1) {
    throw new Error("Concurrent SLA checks created duplicate receipts.");
  }
  console.log("PASS Service 360° SLA alerts: one receipt across eight concurrent worker calls.");
  const escalationRuns = await Promise.all(Array.from({ length: 8 }, () => deliver("docker", [...psql, "-qAt", "-c",
    "select codezero_private.service360_emit_sla_escalations('37000000-0000-4000-8000-000000000001');"
  ], { timeout: 20000 })));
  const escalationReceipts = docker([...psql, "-qAt"], `
    select count(*) from public.service360_audit where organization_id='37000000-0000-4000-8000-000000000001'
      and entity='service360_sla_escalation' and ticket_id='37600000-0000-4000-8000-000000000006';
  `).trim();
  if (escalationReceipts !== "1" || escalationRuns.reduce((sum, run) => sum + Number(run.stdout.trim()), 0) !== 1) {
    throw new Error("Concurrent SLA checks created duplicate escalations.");
  }
  console.log("PASS Service 360° SLA escalation: one escalation across eight concurrent worker calls.");
  const slaAutomationRuns = await Promise.all(Array.from({ length: 8 }, () => deliver("docker", [...psql, "-qAt", "-c",
    "select codezero_private.service360_emit_sla_automations('37000000-0000-4000-8000-000000000001');"
  ], { timeout: 20000 })));
  const slaAutomationResult = docker([...psql, "-qAt"], `
    select t.priority,t.revision,count(a.id) from public.service360_tickets t
    join public.service360_audit a on (a.organization_id,a.ticket_id)=(t.organization_id,t.id)
    where t.organization_id='37000000-0000-4000-8000-000000000001' and t.id='37910000-0000-4000-8000-000000000005'
      and a.entity='service360_automation_run' and a.entity_id='sla_overdue'
    group by t.priority,t.revision;
  `).trim();
  if (slaAutomationResult !== "high|2|1" || slaAutomationRuns.reduce((sum, run) => sum + Number(run.stdout.trim()), 0) !== 1) {
    throw new Error("Concurrent deadline automations did not converge on one execution and priority change.");
  }
  console.log("PASS Service 360° SLA automation: one execution and priority change across eight concurrent worker calls.");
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
  const whatsapp = parseWhatsAppConfig(JSON.stringify({ sandbox: {
    appSecret: "fixture-meta-secret-not-for-production", verifyToken: "fixture-verification-token-123",
    routingKey: "a".repeat(64), accounts: [{ wabaId: "1081", phoneNumberId: "2031", channelId, channelToken: token }],
  } })).get("sandbox");
  const whatsappAccount = whatsapp.accounts[0];
  const signatures = {
    service360_whatsapp_receive: ["p_channel:uuid","p_digest","p_phone_number","p_event","p_thread","p_recipient","p_body","p_received:timestamptz"],
    service360_whatsapp_receipt: ["p_channel:uuid","p_digest","p_hash","p_state","p_observed:timestamptz"],
    service360_whatsapp_prepare: ["p_channel:uuid","p_digest","p_phone_number","p_delivery:uuid","p_lease:uuid"],
    service360_whatsapp_finish: ["p_channel:uuid","p_digest","p_delivery:uuid","p_lease:uuid","p_outcome","p_hash"],
    service360_resend_receive: ["p_channel:uuid","p_digest","p_event","p_thread","p_reply_thread","p_sender","p_envelope",
      "p_message_hash","p_reference_hashes:text[]","p_subject","p_body"],
    service360_resend_receipt: ["p_channel:uuid","p_digest","p_delivery:uuid","p_hash","p_state","p_message_hash"],
    service360_resend_prepare: ["p_channel:uuid","p_digest","p_delivery:uuid","p_lease:uuid","p_mailbox","p_send_from"],
    service360_resend_finish: ["p_channel:uuid","p_digest","p_delivery:uuid","p_lease:uuid","p_hash"],
    service360_web: ["p_channel:uuid","p_action","p_thread","p_request:uuid","p_subject","p_body"],
    service360_external_delivery: ["p_channel:uuid","p_digest","p_action","p_delivery:uuid","p_lease:uuid","p_outcome"],
  };
  async function providerRpc(method, input) {
    const encoded = Buffer.from(JSON.stringify(input)).toString("base64");
    const args = signatures[method].map((item) => {
      const [key, cast] = item.split(":");
      if (cast === "text[]") return `array(select jsonb_array_elements_text(payload->'${key}'))`;
      return cast ? `(payload->>'${key}')::${cast}` : `payload->>'${key}'`;
    });
    return JSON.parse(docker([...psql, "-qAt"], `
      set role service_role;
      with request as (select convert_from(decode('${encoded}','base64'),'UTF8')::jsonb as payload)
      select to_jsonb(public.${method}(${args.join(",")})) from request;
    `));
  }
  function whatsappRequest(content) {
    const raw = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1081", changes: [{
      field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "2031" }, ...content },
    }] }] });
    return new Request("https://service360.example.test/api/service-360/whatsapp/sandbox", { method: "POST",
      headers: { "content-type": "application/json",
        "x-hub-signature-256": "sha256=" + createHmac("sha256", whatsapp.appSecret).update(raw).digest("hex") },
      body: raw });
  }
  const now = Math.floor(Date.now() / 1000).toString();
  let destinationThread;
  const incomingWhatsApp = await handleWhatsAppWebhook(whatsappRequest({ messages: [{
    id: "wamid.FixtureIncoming=", type:"text", from:"15550000001", timestamp: now, text:{ body:"WhatsApp integration fixture" },
  }] }), whatsapp, async (account, event) => {
    destinationThread = event.threadId;
    return providerRpc("service360_whatsapp_receive", {
      p_channel: account.channelId, p_digest: whatsAppChannelDigest(account), p_phone_number: account.phoneNumberId,
      p_event: event.eventId, p_thread: event.threadId, p_recipient: event.encryptedRecipient, p_body: event.body, p_received: event.timestamp,
    });
  });
  if (incomingWhatsApp.status !== 200 || !/^wa:[a-f0-9]{64}$/.test(destinationThread)) throw new Error("WhatsApp webhook persistence failed.");
  const whatsappTicket = docker([...psql,"-qAt"], `select ticket_id from public.service360_external_threads where organization_id='30000000-0000-4000-8000-000000000001' and external_id='${destinationThread}';`).trim();
  if (!/^[0-9a-f-]{36}$/.test(whatsappTicket)) throw new Error("WhatsApp ticket missing.");
  docker(psql, `
    set role authenticated;
    select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
    select public.service360_enqueue_reply('30000000-0000-4000-8000-000000000001','${whatsappTicket}',
      '42000000-0000-4000-8000-000000000008','WhatsApp integration reply');
  `);
  let graphCalls = 0;
  const resultWhatsApp = await sendNextWhatsAppReply(whatsappAccount, whatsapp.routingKey, { version: "v27.0", accessToken: "fixture" }, providerRpc, async (_url, req) => {
    graphCalls += 1;
    if (JSON.parse(req.body).to !== "15550000001") throw new Error("Wrong decrypted WhatsApp destination.");
    return Response.json({ messages: [{ id: "wamid.FixtureOutbound=" }] });
  });
  const receipt = await handleWhatsAppWebhook(whatsappRequest({ statuses: [{
    id: "wamid.FixtureOutbound=", status: "delivered", timestamp: now,
  }] }), whatsapp, (account,event) => providerRpc("service360_whatsapp_receipt", {
    p_channel:account.channelId, p_digest:whatsAppChannelDigest(account),p_hash:event.messageId,
    p_state:event.status,p_observed:event.timestamp,
  }));
  const displayed = docker([...psql,"-qAt"], "select whatsapp_state from public.service360_outbound_messages where id='42000000-0000-4000-8000-000000000008'").trim();
  if (resultWhatsApp !== "accepted" || graphCalls !== 1 || receipt.status !== 200 || displayed !== "delivered") {
    throw new Error("WhatsApp transport contract did not reach the terminal display state.");
  }
  console.log("PASS Service 360° WhatsApp: signed HTTP, PostgreSQL, a mocked Graph response, and signed delivery acknowledgement.");
  const signingKey = Buffer.alloc(32, 35);
  const mailbox = "service@qa.example.test";
  const resend = parseResendConfig(JSON.stringify({
    webhookSecret: "whsec_" + signingKey.toString("base64"), routingKey: "b".repeat(64),
    accounts: [{ channelId, channelToken: token, mailbox, sendFrom: "reply@qa.example.test" }],
  }));
  const emailId = randomUUID();
  const providerId = randomUUID();
  const replyId = randomUUID();
  function resendRequest(type, data) {
    const raw = JSON.stringify({ type, data });
    const id = "msg_service360_fixture";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", signingKey).update(`${id}.${timestamp}.${raw}`).digest("base64");
    return new Request("https://service360.example.test/api/service-360/resend", { method: "POST",
      headers: { "content-type": "application/json", "svix-id": id,
        "svix-timestamp": timestamp, "svix-signature": "v1," + signature },
      body: raw });
  }
  let emailThread;
  async function persistEmail(event) {
    if (event.kind === "message") emailThread = event.threadId;
    const { name, parameters } = resendEventRpc(event);
    return providerRpc(name, parameters);
  }
  const incomingEmail = await handleResendServiceWebhook(resendRequest("email.received", { email_id: emailId, to: [mailbox] }),
    resend, async () => ({ id: emailId, to: [mailbox], from: "client@example.test", subject: "Question",
      text: "Could you assist?", message_id: "<fixture-in@qa.example.test>" }), persistEmail);
  if (incomingEmail.status !== 200 || !/^email:[a-f0-9]{32}$/.test(emailThread)) throw new Error("Resend webhook failed.");
  const emailTicket = docker([...psql,"-qAt"], `select ticket_id from public.service360_external_threads where organization_id='30000000-0000-4000-8000-000000000001' and external_id='${emailThread}';`).trim();
  if (!/^[0-9a-f-]{36}$/.test(emailTicket)) throw new Error("Resend ticket missing.");
  docker(psql, `
    set role authenticated;
    select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
    select public.service360_enqueue_reply('30000000-0000-4000-8000-000000000001','${emailTicket}',
      '${replyId}','Email integration reply');
  `);
  let sentEmail;
  const resultResend = await sendNextResendReply(resend.accounts[0], resend.routingKey, "fixture", providerRpc, async (_url, req) => {
    sentEmail = JSON.parse(req.body);
    return Response.json({ id: providerId });
  });
  if (resultResend !== "accepted" || sentEmail?.to[0] !== "client@example.test" || sentEmail?.text !== "Email integration reply") {
    throw new Error("Resend delivery did not preserve the saved reply.");
  }
  const emailReceipt = await handleResendServiceWebhook(resendRequest("email.delivered", {
    email_id: providerId, message_id: "<fixture-out@qa.example.test>",
    tags: Object.fromEntries(sentEmail.tags.map(({ name, value }) => [name, value])),
  }), resend, () => { throw new Error("Unexpected receiving lookup"); }, persistEmail);
  const emailDisplay = docker([...psql,"-qAt"], `select state,resend_state from public.service360_outbound_messages where id='${replyId}'`).trim();
  if (emailReceipt.status !== 200 || emailDisplay !== "sent|delivered") {
    throw new Error("Resend transport did not persist the terminal delivery status.");
  }
  console.log("PASS Service 360° Resend: signed HTTP, PostgreSQL, a mocked Resend response, and signed delivery acknowledgement.");
  if (process.env.SERVICE360_WEB_BROWSER === "1") {
    const { checkWebBrowser } = await import("./service360-web-browser-check.mjs");
    const [chat, form] = docker([...psql, "-qAt"], `
      set role authenticated;
      select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
      select public.service360_configure_web('30000000-0000-4000-8000-000000000001',
        '31000000-0000-4000-8000-000000000001','Browser QA Chat','chat');
      select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',false);
      select public.service360_configure_web('30000000-0000-4000-8000-000000000002',
        '31000000-0000-4000-8000-000000000002','Browser QA Form','form');
    `).trim().split("\n").filter((_line, index) => index % 2 === 1);
    if (![chat, form].every((id) => /^[0-9a-f-]{36}$/.test(id))) throw new Error("Browser fixtures unavailable.");
    await checkWebBrowser({ chat, form, exchange: (params) => providerRpc("service360_web", params),
      enqueue: () => {
        const saved = docker([...psql, "-qAt"], `
          select id from public.service360_tickets where external_channel_id='${chat}';
        `).trim();
        if (!/^[0-9a-f-]{36}$/.test(saved)) throw new Error("Browser fixture did not create exactly one ticket.");
        const output = docker([...psql, "-qAt"], `
          set role authenticated;
          select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
          select public.service360_enqueue_reply('30000000-0000-4000-8000-000000000001',
            '${saved}',gen_random_uuid(),'Respuesta del agente');
        `);
        if (!output.trimEnd().endsWith("queued")) throw new Error("Browser fixture reply was not queued.");
      },
    });
  }
  docker(psql, `
    set role authenticated;
    select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
    select public.service360_set_staff('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','agent');
    select public.service360_set_routing_agent('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003',1,2);
    select public.service360_set_routing('30000000-0000-4000-8000-000000000001',true);
  `);
  await Promise.all(Array.from({ length: 8 }, (_, index) => deliver("docker", [...psql, "-qAt", "-c", `
    set role authenticated;
    select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
    insert into public.service360_tickets (organization_id,subject,description)
      values ('30000000-0000-4000-8000-000000000001','routing-parallel-${index}','Availability contention test');
  `], { timeout: 20000 })));
  const routingCount = docker([...psql,"-qAt"], `
    select count(*) || '|' || count(assigned_to) from public.service360_tickets
      where organization_id='30000000-0000-4000-8000-000000000001' and subject like 'routing-parallel-%';
  `).trim();
  if (routingCount !== "8|1") throw new Error("Concurrent automatic routing exceeded the agent's capacity.");
  console.log("PASS Service 360° routing: eight simultaneous tickets competed for one slot.");
} finally {
  if (started) docker(["rm", "--force", name]);
}
