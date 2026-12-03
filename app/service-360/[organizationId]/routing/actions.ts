"use server";

import { redirect } from "next/navigation";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { AVAILABILITY_SOURCES, parseRoutingAgent, parseSkillCodes } from "../../../../lib/service360/routing";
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
  const settings = parseRoutingAgent(form.get("capacity"), form.get("availability") ?? "");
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

export async function setAgentEligibility(org: string, language: Service360Locale, agent: string, form: FormData) {
  const { supabase } = await requireService360(org, "supervise");
  const departments = form.getAll("department");
  const languages = form.getAll("language");
  const skills = parseSkillCodes(form.get("skills"));
  if (!isService360Id(agent) || !skills || departments.length > 100 || !departments.every(isService360Id) ||
      languages.length > LOCALES.length || !languages.every((item) => isOption(LOCALES, item))) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_set_agent_eligibility", {
    p_org: org, p_agent: agent, p_departments: departments, p_languages: languages, p_skills: skills,
  });
  finish(org, language, error ? "failed" : data === "saved" ? "saved" : "invalid");
}

export async function setDepartmentRule(org: string, language: Service360Locale, department: string, form: FormData) {
  const { supabase } = await requireService360(org, "supervise");
  const requiredLanguage = form.get("language");
  const skills = parseSkillCodes(form.get("skills"));
  if (!isService360Id(department) || !skills || (requiredLanguage !== "" && !isOption(LOCALES, requiredLanguage))) {
    finish(org, language, "invalid");
  }
  const { data, error } = await supabase.rpc("service360_set_department_rule", {
    p_org: org, p_department: department, p_enabled: form.get("enabled") === "on", p_language: requiredLanguage || null, p_skills: skills,
  });
  finish(org, language, error ? "failed" : data === "saved" ? "saved" : "invalid");
}

export async function setChannelDepartment(org: string, language: Service360Locale, channel: string, form: FormData) {
  const { supabase } = await requireService360(org, "supervise");
  const department = form.get("department");
  if (!isService360Id(channel) || (department !== "" && !isService360Id(department))) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_set_channel_department", {
    p_org: org, p_channel: channel, p_department: department || null,
  });
  finish(org, language, error ? "failed" : data === "saved" ? "saved" : "invalid");
}

export async function setAvailabilitySource(org: string, language: Service360Locale, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const source = form.get("source");
  if (!isOption(AVAILABILITY_SOURCES, source)) finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_set_availability_source", { p_org: org, p_source: source });
  finish(org, language, error ? "failed" : data === "saved" ? "saved" : "invalid");
}

export async function setTimeOffAvailability(org: string, language: Service360Locale, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const enabled = form.get("respectTimeOff");
  if (enabled !== "on" && enabled !== "off") finish(org, language, "invalid");
  const { data, error } = await supabase.rpc("service360_set_time_off_availability", { p_org: org, p_enabled: enabled === "on" });
  finish(org, language, error ? "failed" : data === "saved" ? "saved" : "invalid");
}
