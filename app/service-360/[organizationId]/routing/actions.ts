"use server";

import { redirect } from "next/navigation";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { parseRoutingAgent } from "../../../../lib/service360/routing";
import { isOption, isService360Id, LOCALES, type Service360Locale } from "../../../../lib/service360/values";

type Result = "saved" | "invalid" | "failed" | "rateLimited" | "distributed";

function finish(org: string, language: Service360Locale, result: Result, count?: number): never {
  const query = new URLSearchParams({ lang: isOption(LOCALES, language) ? language : "es", result });
  if (count !== undefined) query.set("count", String(count));
  redirect(`${service360Route(org)}/routing?${query}`);
}

export async function setRouting(org: string, language: Service360Locale, enabled: boolean) {
  const { supabase } = await requireService360(org, "supervise");
  if (typeof enabled !== "boolean") finish(org, language, "invalid");
  const { error } = await supabase.rpc("service360_set_routing", { p_org: org, p_enabled: enabled });
  finish(org, language, error ? "failed" : "saved");
}

export async function setRoutingAgent(org: string, language: Service360Locale, agent: string, form: FormData) {
  const { supabase } = await requireService360(org, "supervise");
  const settings = parseRoutingAgent(form.get("capacity"), form.get("availability"));
  if (!settings || !isService360Id(agent)) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_set_routing_agent", {
    p_org: org, p_agent: agent, p_limit: settings.capacity, p_hours: settings.hours,
  });
  finish(org, language, error ? "failed" : data === "saved" ? "saved" : "invalid");
}

export async function routeBacklog(org: string, language: Service360Locale) {
  const { supabase } = await requireService360(org, "supervise");
  const { data, error } = await supabase.rpc("service360_route_backlog", { p_org: org });
  if (error || typeof data !== "number") {
    finish(org, language, error?.message === "SERVICE360_RATE_LIMIT" ? "rateLimited" : "failed");
  }
  finish(org, language, "distributed", data);
}
