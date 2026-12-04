"use server";

import { parseEmbedOrigins } from "../../../lib/service360/web-embed";
import { RETENTION_OPTIONS } from "../../../lib/service360/attachments-copy";
import { suggestService360Reply } from "../../../lib/nara/service360-evidence";
import { CALL_DIRECTIONS, CALL_OUTCOMES } from "../../../lib/service360/phone-copy";
import { QUALITY_CRITERIA } from "../../../lib/service360/quality-copy";
import { WEB_THEMES } from "../../../lib/service360/brand-theme";
import { redirect } from "next/navigation";
import { isService360Id, requireService360, service360Route } from "../../../lib/service360/access";
import { isOption, LOCALES, PRIORITY, STAFF_ROLE, STATUS, TICKET_CATEGORIES, type Service360Locale } from "../../../lib/service360/values";

function field(form: FormData, name: string, max: number) {
  const entry = form.get(name);
  return typeof entry === "string" && entry.trim().length <= max ? entry.trim() : "";
}

function writeError(error: { message: string }) {
  return error.message === "SERVICE360_RATE_LIMIT" ? "rateLimited" : "failed";
}

function finish(org: string, language: Service360Locale, result: "saved" | "invalid" | "conflict" | "failed" | "rateLimited" | "queued", ticketId?: string): never {
  const query = new URLSearchParams({ result, lang: isOption(LOCALES, language) ? language : "es" });
  if (ticketId) query.set("ticket", ticketId);
  redirect(`${service360Route(org)}?${query}`);
}

export async function createTicket(org: string, language: Service360Locale, form: FormData) {
  const { supabase } = await requireService360(org, "write");
  const subject = field(form, "subject", 200);
  const description = field(form, "description", 8000);
  const priority = form.get("priority");
  const brand = form.get("brand");
  const department = form.get("department");
  const routingLanguage = form.get("routingLanguage");
  if (!subject || !description || !isOption(PRIORITY, priority) ||
      (brand !== "" && !isService360Id(brand)) || (department !== "" && !isService360Id(department)) ||
      (routingLanguage !== "" && routingLanguage !== null && !isOption(LOCALES, routingLanguage))) {
    finish(org, language, "invalid");
  }
  const { data, error } = await supabase.from("service360_tickets").insert({
    organization_id: org, subject, description, priority, brand_id: brand || null, department_id: department || null,
    routing_language: routingLanguage || null,
  }).select("id").single();
  if (error) finish(org, language, writeError(error));
  finish(org, language, "saved", data.id);
}

async function currentTicket(org: string, language: Service360Locale, ticket: string, revision: number,
  supabase: Awaited<ReturnType<typeof requireService360>>["supabase"]) {
  if (!isService360Id(ticket) || !Number.isSafeInteger(revision) || revision < 1) finish(org, language, "invalid");
  const { data, error } = await supabase.from("service360_tickets")
    .select("status,priority,assigned_to,revision,category").eq("organization_id", org).eq("id", ticket).maybeSingle();
  if (error) finish(org, language, "failed", ticket);
  if (!data || data.revision !== revision) finish(org, language, "conflict", ticket);
  return data;
}

export async function updateTicket(org: string, language: Service360Locale, ticket: string, revision: number, form: FormData) {
  const { supabase } = await requireService360(org, "write");
  const status = form.get("status");
  const priority = form.get("priority");
  const category = form.get("category");
  if (!isOption(STATUS, status) || !isOption(PRIORITY, priority) ||
      (category !== null && category !== "" && !isOption(TICKET_CATEGORIES, category))) finish(org, language, "invalid");
  const current = await currentTicket(org, language, ticket, revision, supabase);
  const updatedCategory = category === null ? current.category : category || null;
  if (current.status === status && current.priority === priority && current.category === updatedCategory) finish(org, language, "saved", ticket);
  const { data, error } = await supabase.from("service360_tickets").update({ status, priority, category: updatedCategory })
    .eq("organization_id", org).eq("id", ticket).eq("revision", revision).select("id").maybeSingle();
  finish(org, language, error ? writeError(error) : data ? "saved" : "conflict", ticket);
}

export async function assignTicket(org: string, language: Service360Locale, ticket: string, revision: number, form: FormData) {
  const { supabase } = await requireService360(org, "supervise");
  const assignee = form.get("assignee");
  if (assignee !== "" && !isService360Id(assignee)) finish(org, language, "invalid");
  const current = await currentTicket(org, language, ticket, revision, supabase);
  if (current.assigned_to === (assignee || null)) finish(org, language, "saved", ticket);
  const { data, error } = await supabase.from("service360_tickets").update({ assigned_to: assignee || null })
    .eq("organization_id", org).eq("id", ticket).eq("revision", revision).select("id").maybeSingle();
  finish(org, language, error ? writeError(error) : data ? "saved" : "conflict", ticket);
}

export async function setTicketEligibility(org: string, language: Service360Locale, ticket: string, revision: number, form: FormData) {
  const { supabase } = await requireService360(org, "supervise");
  const department = form.get("department");
  const routingLanguage = form.get("routingLanguage");
  if (!isService360Id(ticket) || !Number.isSafeInteger(revision) || revision < 1 ||
      (department !== "" && !isService360Id(department)) || (routingLanguage !== "" && !isOption(LOCALES, routingLanguage))) {
    finish(org, language, "invalid");
  }
  const { data, error } = await supabase.rpc("service360_set_ticket_eligibility", {
    p_org: org, p_ticket: ticket, p_revision: revision, p_department: department || null, p_language: routingLanguage || null,
  });
  finish(org, language, error ? writeError(error) : isOption(["saved", "invalid", "conflict"], data) ? data : "failed", ticket);
}

export async function addNote(org: string, language: Service360Locale, ticket: string, form: FormData) {
  const { supabase } = await requireService360(org, "write");
  if (!isService360Id(ticket)) finish(org, language, "invalid");
  const body = field(form, "note", 4000);
  if (!body) finish(org, language, "invalid", ticket);
  const { error } = await supabase.from("service360_notes").insert({ organization_id: org, ticket_id: ticket, body });
  finish(org, language, error ? writeError(error) : "saved", ticket);
}

export async function createStructure(org: string, language: Service360Locale, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const name = field(form, "name", 120);
  const kind = form.get("kind");
  if (!name || !isOption(["brand", "unit", "department"], kind)) finish(org, language, "invalid");
  if (kind === "department") {
    const unit = form.get("unit");
    if (!isService360Id(unit)) finish(org, language, "invalid");
    const { error } = await supabase.from("service360_departments").insert({
      organization_id: org, business_unit_id: unit, name,
    });
    finish(org, language, error ? "failed" : "saved");
  }
  const { error } = await supabase.from(kind === "brand" ? "service360_brands" : "service360_business_units")
    .insert({ organization_id: org, name });
  finish(org, language, error ? "failed" : "saved");
}

export async function setResolutionSla(org: string, language: Service360Locale, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const priority = form.get("priority");
  const rawMinutes = form.get("minutes");
  const minutes = typeof rawMinutes === "string" && /^\d{1,5}$/.test(rawMinutes) ? Number(rawMinutes) : 0;
  if (!isOption(PRIORITY, priority) || minutes < 1 || minutes > 43200) finish(org, language, "invalid");
  const { error } = await supabase.rpc("service360_set_resolution_sla", { p_org: org, p_priority: priority, p_minutes: minutes });
  finish(org, language, error ? "failed" : "saved");
}

function clockMinutes(value: string) {
  return /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value)
    ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
    : null;
}

export async function saveSlaCalendar(org: string, language: Service360Locale, remove: boolean, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const timeZone = field(form, "zone", 64);
  const opens = clockMinutes(field(form, "opens", 5));
  const closes = clockMinutes(field(form, "closes", 5));
  const weekdays = form.getAll("day");
  if (!remove && (!timeZone || opens === null || closes === null ||
      !weekdays.length || weekdays.some((day) => typeof day !== "string" || !/^[0-6]$/.test(day)))) {
    finish(org, language, "invalid");
  }

  const { data, error } = await supabase.rpc("service360_save_sla_calendar", {
    p_org: org, p_time_zone: timeZone,
    p_days: remove ? 0 : weekdays.reduce<number>((mask, day) => mask | (1 << Number(day)), 0),
    p_opens: opens ?? 0, p_closes: closes ?? 0,
  });
  finish(org, language, error ? "failed" : data === "invalid" ? "invalid" : "saved");
}

export async function setSlaException(
  org: string, language: Service360Locale, kind: "closed" | "hours" | "remove", form: FormData,
) {
  const { supabase } = await requireService360(org, "configure");
  const date = field(form, "closedOn", 10);
  const parsed = new Date(date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith("0000") || !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date) finish(org, language, "invalid");
  if (kind === "hours") {
    const opens = clockMinutes(field(form, "opens", 5));
    const closes = clockMinutes(field(form, "closes", 5));
    if (opens === null || closes === null) finish(org, language, "invalid");
    const { data, error } = await supabase.rpc("service360_set_sla_hours", {
      p_org: org, p_on: date, p_opens: opens, p_closes: closes,
    });
    finish(org, language, error ? "failed" : data === "saved" ? "saved" : "invalid");
  }
  const { data, error } = await supabase.rpc("service360_set_sla_closure", {
    p_org: org, p_on: date, p_closed: kind === "closed",
  });
  finish(org, language, error ? "failed" : data === "saved" ? "saved" : "invalid");
}

export async function removeResolutionSla(org: string, language: Service360Locale, priority: string) {
  const { supabase } = await requireService360(org, "configure");
  if (!isOption(PRIORITY, priority)) finish(org, language, "invalid");
  const { error } = await supabase.from("service360_sla_rules").delete()
    .eq("organization_id", org).eq("priority", priority);
  finish(org, language, error ? "failed" : "saved");
}

export async function setStaff(org: string, language: Service360Locale, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const user = form.get("user");
  const role = form.get("role");
  if (!isService360Id(user) || (!isOption(STAFF_ROLE, role) && role !== "remove")) finish(org, language, "invalid");
  const staff = supabase.from("service360_staff");
  const { error } = role === "remove"
    ? await staff.delete().eq("organization_id", org).eq("user_id", user)
    : await supabase.rpc("service360_set_staff", { p_org: org, p_user: user, p_role: role });
  finish(org, language, error ? "failed" : "saved");
}

export async function createWebChannel(org: string, language: Service360Locale, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const brand = form.get("brand");
  const name = field(form, "name", 120);
  const kind = form.get("kind");
  if (!isService360Id(brand) || !name || !isOption(["chat", "form"], kind)) finish(org, language, "invalid");

  const { data, error } = await supabase.rpc("service360_configure_web", {
    p_org: org, p_brand: brand, p_name: name, p_kind: kind,
  });
  finish(org, language, !error && isService360Id(data) ? "saved" : "failed");
}

export async function configureAttachmentRetention(org: string, language: Service360Locale, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const raw = form.get("days");
  const days = raw === "keep" ? null : Number(raw);
  if (days !== null && !RETENTION_OPTIONS.includes(days as (typeof RETENTION_OPTIONS)[number])) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_set_attachment_retention", { p_org: org, p_days: days });
  finish(org, language, error ? "failed" : data === "saved" || data === "unchanged" ? "saved" : "invalid");
}

export async function purgeExpiredAttachments(org: string, language: Service360Locale) {
  const { supabase } = await requireService360(org, "configure");
  const { error } = await supabase.rpc("service360_purge_attachments_now", { p_org: org });
  finish(org, language, error ? "failed" : "saved");
}

export async function configureWebEmbed(org: string, language: Service360Locale, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const channel = form.get("channel");
  const origins = parseEmbedOrigins(form.get("origins") ?? "");
  if (!isService360Id(channel) || !origins) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_set_web_embed", { p_org: org, p_channel: channel, p_origins: origins });
  finish(org, language, error ? "failed" : data === "invalid" ? "invalid" : data === "saved" || data === "unchanged" ? "saved" : "failed");
}

export async function configureExternalChannel(org: string, language: Service360Locale, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const operation = form.get("operation");
  const brand = form.get("brand");
  const channel = form.get("channel");
  const name = field(form, "name", 120);
  const digest = field(form, "digest", 64).toLowerCase();
  if (!isOption(["create", "rotate", "revoke"], operation) ||
      (operation === "create" && (!isService360Id(brand) || !name)) ||
      (operation !== "create" && !isService360Id(channel)) ||
      (operation !== "revoke" && !/^[0-9a-f]{64}$/.test(digest))) {
    finish(org, language, "invalid");
  }

  const { data, error } = await supabase.rpc("service360_configure_channel", {
    p_org: org,
    p_channel: operation === "create" ? null : channel,
    p_brand: operation === "create" ? brand : null,
    p_name: operation === "create" ? name : null,
    p_digest: operation === "revoke" ? null : digest,
  });
  finish(org, language, !error && isService360Id(data) ? "saved" : "failed");
}

export async function queueExternalReply(org: string, language: Service360Locale, ticket: string, messageId: string, form: FormData) {
  const { supabase } = await requireService360(org, "write");
  if (!isService360Id(ticket) || !isService360Id(messageId)) finish(org, language, "invalid");
  const body = field(form, "body", 8000);
  if (!body || /[\u0000\uD800-\uDFFF]/u.test(body)) finish(org, language, "invalid", ticket);
  const { data, error } = await supabase.rpc("service360_enqueue_reply", {
    p_org: org, p_ticket: ticket, p_message: messageId, p_body: body,
  });
  finish(org, language, error ? writeError(error) : data === "queued" ? "queued" : data === "conflict" ? "conflict" : "failed", ticket);
}

export async function saveQualityForm(org: string, language: Service360Locale, revision: number, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const values = QUALITY_CRITERIA.map((criterion) => field(form, criterion, 2));
  if (!Number.isSafeInteger(revision) || revision < 1 || values.some((value) => !/^[1-9][0-9]?$/.test(value))) {
    finish(org, language, "invalid");
  }
  const [clarity, resolution, protocol] = values.map(Number);
  const criteria = Object.fromEntries(QUALITY_CRITERIA.flatMap((key) => {
    const label = field(form, `${key}Label`, 60);
    const guidance = field(form, `${key}Guidance`, 240);
    return label || guidance ? [[key, { label, guidance }]] : [];
  }));
  if (QUALITY_CRITERIA.some((key) => String(form.get(`${key}Label`) ?? "").trim().length > 60 ||
      String(form.get(`${key}Guidance`) ?? "").trim().length > 240)) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_save_quality_form", {
    p_org: org, p_expected: revision, p_clarity: clarity, p_resolution: resolution, p_protocol: protocol, p_criteria: criteria,
  });
  finish(org, language, error ? "failed" : data === "saved" || data === "conflict" ? data : "invalid");
}

export async function recordQualityReview(org: string, language: Service360Locale, ticket: string, revision: number, weightRevision: number, form: FormData) {
  const { supabase } = await requireService360(org, "supervise");
  const scores = QUALITY_CRITERIA.map((criterion) => field(form, criterion, 1));
  if (!isService360Id(ticket) || !Number.isSafeInteger(revision) || revision < 1 ||
      !Number.isSafeInteger(weightRevision) || weightRevision < 1 || scores.some((score) => !/^[0-4]$/.test(score))) finish(org, language, "invalid");
  const [clarity, resolution, protocol] = scores.map(Number);
  const { data, error } = await supabase.rpc("service360_record_weighted_review", {
    p_org: org, p_ticket: ticket, p_revision: revision, p_clarity: clarity, p_resolution: resolution, p_protocol: protocol,
    p_expected: weightRevision,
  });
  finish(org, language, error ? "failed" : data === true ? "saved" : "conflict", ticket);
}

export async function sharePortalDocument(org: string, language: Service360Locale, ticket: string, customer: string, id: string, form: FormData) {
  const { supabase } = await requireService360(org, "supervise");
  const file = form.get("document");
  if (![ticket, customer, id].every(isService360Id) || !(file instanceof File) ||
      file.size < 5 || file.size > 524288 || !/\.pdf$/i.test(file.name) ||
      file.name.length > 120 || /[\u0000-\u001f\u007f]/.test(file.name)) finish(org, language, "invalid", ticket);
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.subarray(0, 5).toString("ascii") !== "%PDF-") finish(org, language, "invalid", ticket);
  const { data, error } = await supabase.rpc("service360_share_portal_document", {
    p_org: org, p_ticket: ticket, p_customer: customer, p_id: id, p_filename: file.name, p_payload: bytes.toString("base64"),
  });
  finish(org, language, error ? "failed" : data === true ? "saved" : "invalid", ticket);
}

export async function removePortalDocument(org: string, language: Service360Locale, ticket: string, id: string) {
  const { supabase } = await requireService360(org, "supervise");
  if (!isService360Id(ticket) || !isService360Id(id)) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_remove_portal_document", { p_org: org, p_ticket: ticket, p_id: id });
  finish(org, language, !error && data === true ? "saved" : "failed", ticket);
}

export async function assignQualityTraining(org: string, language: Service360Locale, ticket: string, criterion: string, assignee: string) {
  const { supabase } = await requireService360(org, "supervise");
  if (!isService360Id(ticket) || !isService360Id(assignee) || !isOption(["clarity", "resolution", "protocol"], criterion)) {
    finish(org, language, "invalid");
  }
  const { data, error } = await supabase.rpc("service360_assign_training", {
    p_org: org, p_ticket: ticket, p_criterion: criterion, p_assignee: assignee,
  });
  finish(org, language, error ? "failed" : data === true ? "saved" : "conflict", ticket);
}

export async function setWebBrandTheme(org: string, language: Service360Locale, brand: string, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const theme = form.get("theme");
  if (!isService360Id(brand) || !isOption(WEB_THEMES, theme)) finish(org, language, "invalid");
  const { data, error } = await supabase.from("service360_brands").update({ web_theme: theme })
    .eq("organization_id", org).eq("id", brand).select("id").maybeSingle();
  finish(org, language, error ? "failed" : data ? "saved" : "invalid");
}

export async function approveQualityReview(org: string, language: Service360Locale, ticket: string) {
  const { supabase } = await requireService360(org, "supervise");
  if (!isService360Id(ticket)) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_approve_quality", {
    p_org: org, p_ticket: ticket, p_rubric: 1,
  });
  finish(org, language, error ? "failed" : data === true ? "saved" : "conflict", ticket);
}

export type NaraReplyResult =
  | { status: "idle" }
  | { status: "empty" | "failed"; query: string }
  | { status: "found"; query: string; title: string; excerpt: string };

export async function findNaraReply(org: string, ticket: string, _previous: NaraReplyResult, form: FormData): Promise<NaraReplyResult> {
  const { supabase } = await requireService360(org, "write");
  const query = field(form, "query", 120);
  if (!query || !isService360Id(ticket)) return { status: "empty", query };
  const { data, error } = await supabase.rpc("service360_staff_knowledge", { p_org: org, p_ticket: ticket, p_query: query });
  if (error) return { status: "failed", query };
  const suggestion = suggestService360Reply((data ?? []).map((article: { article_id: string; title: string; body: string }) =>
    ({ id: article.article_id, title: article.title, body: article.body })), query);
  return suggestion ? { status: "found", query, ...suggestion } : { status: "empty", query };
}

export async function recordTicketCall(org: string, language: Service360Locale, ticket: string, id: string, form: FormData) {
  const { supabase } = await requireService360(org, "write");
  const direction = form.get("direction");
  const outcome = form.get("outcome");
  const duration = form.get("duration");
  const ticketId = isService360Id(ticket) ? ticket : undefined;
  if (!ticketId || !isService360Id(id) || !isOption(CALL_DIRECTIONS, direction) || !isOption(CALL_OUTCOMES, outcome) ||
    typeof duration !== "string" || (duration !== "" && !/^\d{1,5}$/.test(duration))) {
    finish(org, language, "invalid", ticketId);
  }
  const { data, error } = await supabase.rpc("service360_record_call", {
    p_org: org, p_ticket: ticketId, p_call: id, p_direction: direction, p_outcome: outcome,
    p_duration: duration === "" ? null : Number(duration),
  });
  finish(org, language, error ? writeError(error) : data === "saved" || data === "conflict" ? data : "invalid", ticketId);
}

export async function enablePhoneChannel(org: string, language: Service360Locale, channel: string) {
  const { supabase } = await requireService360(org, "configure");
  if (!isService360Id(channel)) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_enable_phone_channel", { p_org: org, p_channel: channel });
  finish(org, language, error ? "failed" : data === "saved" ? "saved" : "invalid");
}

export async function setDuplicateTicket(org: string, language: Service360Locale, ticket: string, expected: string | null, form: FormData) {
  const { supabase } = await requireService360(org, "supervise");
  const canonical = form.get("canonical");
  if (!isService360Id(ticket) || (expected !== null && !isService360Id(expected)) ||
      (canonical !== "" && !isService360Id(canonical))) finish(org, language, "invalid", ticket);
  const { data, error } = await supabase.rpc("service360_link_duplicate", {
    p_org: org, p_ticket: ticket, p_canonical: canonical || null, p_expected: expected,
  });
  finish(org, language, !error && isOption(["saved", "invalid", "conflict"], data) ? data : "failed", ticket);
}
