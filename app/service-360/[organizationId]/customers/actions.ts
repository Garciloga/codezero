"use server";

import { redirect } from "next/navigation";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { COMMITMENT_STATUS, CUSTOMER_CHANNELS, customerField, customerRoute, isCommitmentDate, type CommitmentStatus, type CustomerSearch } from "../../../../lib/service360/customers";
import { isOption, isService360Id, LOCALES, type Service360Locale } from "../../../../lib/service360/values";

const RESULTS = ["saved", "invalid", "duplicate", "conflict", "failed", "rateLimited"] as const;

function finish(org: string, language: Service360Locale, result: typeof RESULTS[number], customer?: string | null, ticket?: string | null, status?: CommitmentStatus): never {
  const query = new URLSearchParams({ lang: isOption(LOCALES, language) ? language : "es", result });
  if (customer) query.set("customer", customer);
  if (ticket) query.set("ticket", ticket);
  if (status) query.set("commitments", status);
  redirect(`${customerRoute(org)}?${query}`);
}

export async function searchCustomers(org: string, _state: CustomerSearch, form: FormData): Promise<CustomerSearch> {
  const { supabase } = await requireService360(org, "write");
  const query = customerField(form, "query", 120)?.replaceAll("*", "").replace(/[\\%_]/g, "\\$&");
  if (!query) return { status: "results", rows: [] };
  const { data, error } = await supabase.from("service360_customers").select("id,display_name,company")
    .eq("organization_id", org).ilike("display_name", `%${query}%`).order("display_name").order("id").limit(30);
  return error ? { status: "failed", rows: [] } : { status: "results", rows: data ?? [] };
}

export async function saveCustomer(org: string, language: Service360Locale, customer: string | null, revision: number | null,
  ticket: string | null, form: FormData) {
  const { supabase } = await requireService360(org, "write");
  const name = customerField(form, "name", 160);
  const company = customerField(form, "company", 160);
  const email = customerField(form, "email", 254);
  const phone = customerField(form, "phone", 16);
  const preferred = form.get("preferred");
  if ((customer !== null && (!isService360Id(customer) || !Number.isSafeInteger(revision) || (revision ?? 0) < 1)) ||
      (ticket !== null && !isService360Id(ticket)) || !name || company === null || email === null || phone === null ||
      (preferred !== "" && !isOption(CUSTOMER_CHANNELS, preferred))) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_save_customer", {
    p_org: org, p_customer: customer, p_revision: revision, p_name: name,
    p_company: company || null, p_email: email || null, p_phone: phone || null, p_preferred: preferred || null,
  });
  if (error) finish(org, language, error.message === "SERVICE360_RATE_LIMIT" ? "rateLimited" : "failed", customer, ticket);
  const result = isOption(RESULTS, data?.status) ? data.status : "failed";
  finish(org, language, result, isService360Id(data?.id) ? data.id : customer, ticket);
}

export async function linkCustomer(org: string, language: Service360Locale, ticket: string, customer: string | null, expected: string | null) {
  const { supabase } = await requireService360(org, "write");
  if (!isService360Id(ticket) || (customer !== null && !isService360Id(customer)) ||
      (expected !== null && !isService360Id(expected))) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_link_customer", {
    p_org: org, p_ticket: ticket, p_customer: customer, p_expected: expected,
  });
  if (error || data !== "saved") finish(org, language, data === "conflict" ? "conflict" : "failed", customer, ticket);
  redirect(`${service360Route(org)}?${new URLSearchParams({ lang: isOption(LOCALES, language) ? language : "es", ticket, result: "saved" })}`);
}

export async function setHarkatSharing(org: string, language: Service360Locale, enabled: boolean) {
  const { supabase } = await requireService360(org, "configure");
  if (typeof enabled !== "boolean") finish(org, language, "invalid");
  const { error } = await supabase.rpc("service360_set_harkat_sharing", { p_org: org, p_enabled: enabled });
  finish(org, language, error ? "failed" : "saved");
}


export async function assignResponsible(org: string, language: Service360Locale, customer: string, revision: number,
  ticket: string | null, form: FormData) {
  const { supabase } = await requireService360(org, "supervise");
  const agent = form.get("agent");
  if (!isService360Id(customer) || !Number.isSafeInteger(revision) || revision < 1 ||
      (ticket !== null && !isService360Id(ticket)) || (agent !== "" && !isService360Id(agent))) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_set_customer_responsible", {
    p_org: org, p_customer: customer, p_agent: agent || null, p_revision: revision,
  });
  const result = error?.message === "SERVICE360_RATE_LIMIT" ? "rateLimited" : isOption(RESULTS, data) ? data : "failed";
  finish(org, language, result, customer, ticket);
}

export async function saveCommitment(org: string, language: Service360Locale, customer: string, ticket: string | null,
  task: string, revision: number | null, view: CommitmentStatus, form: FormData) {
  const { supabase } = await requireService360(org, "write");
  const title = customerField(form, "title", 240);
  const due = form.get("due");
  const status = form.get("status");
  if (!isService360Id(customer) || !isService360Id(task) || (ticket !== null && !isService360Id(ticket)) ||
      (revision !== null && (!Number.isSafeInteger(revision) || revision < 1)) ||
      !title || !isCommitmentDate(due) || !isOption(COMMITMENT_STATUS, status) || !isOption(COMMITMENT_STATUS, view)) {
    finish(org, language, "invalid", isService360Id(customer) ? customer : null, isService360Id(ticket) ? ticket : null);
  }
  const { data, error } = await supabase.rpc("service360_save_customer_commitment", {
    p_org: org, p_customer: customer, p_commitment: task, p_revision: revision, p_title: title, p_due: due, p_status: status,
  });
  const result = error?.message === "SERVICE360_RATE_LIMIT" ? "rateLimited" : isOption(RESULTS, data) ? data : "failed";
  finish(org, language, result, customer, ticket, revision === null && result === "saved" ? "pending" : view);
}

export async function setPortalAccess(org: string, language: Service360Locale, customer: string, revision: number, enabled: boolean) {
  const { supabase } = await requireService360(org, "supervise");
  if (!isService360Id(customer) || !Number.isSafeInteger(revision) || revision < 1 || typeof enabled !== "boolean") {
    finish(org, language, "invalid");
  }
  const { data, error } = await supabase.rpc("service360_set_portal_access", {
    p_org: org, p_customer: customer, p_revision: revision, p_enable: enabled,
  });
  finish(org, language, !error && isOption(RESULTS, data) ? data : "failed", customer);
}
