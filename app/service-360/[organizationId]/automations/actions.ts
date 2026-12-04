"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { AUTOMATION_ACTIONS, AUTOMATION_EVENTS, SLA_AUTOMATION_EVENTS } from "../../../../lib/service360/automations-copy";
import { isOption, isService360Id, LOCALES, PRIORITY, type Service360Locale } from "../../../../lib/service360/values";

export type BuilderResult =
  | { status: "idle" | "saved" | "invalid" | "failed" | "duplicate" }
  | { status: "preview"; count: number; department: string; priority: string; event: typeof AUTOMATION_EVENTS[number] };

export async function saveOrPreview(org: string, _previous: BuilderResult, form: FormData): Promise<BuilderResult> {
  const { supabase } = await requireService360(org, "configure");
  const intent = form.get("intent");
  const department = form.get("department");
  const priority = form.get("priority");
  const event = form.get("event");
  const action = form.get("action");
  const target = form.get("target");
  if (!isOption(["preview", "save"], intent) || (department !== "" && !isService360Id(department)) ||
    (priority !== "" && !isOption(PRIORITY, priority)) || !isOption(AUTOMATION_EVENTS, event) ||
    !isOption(AUTOMATION_ACTIONS, action) || (action === "reminder" && !isOption(SLA_AUTOMATION_EVENTS, event)) ||
    (action === "set_priority" && !isOption(PRIORITY, target))) {
    return { status: "invalid" };
  }
  const scope = { p_org: org, p_department: department || null, p_match_priority: priority || null };
  if (intent === "preview") {
    const { data, error } = await supabase.rpc("service360_preview_automation", { ...scope, p_event: event });
    if (error) return { status: "failed" };
    return typeof data === "number" ? { status: "preview", count: data, department, priority, event } : { status: "invalid" };
  }

  const name = form.get("name");
  if (typeof name !== "string" || !name.trim() || name.trim().length > 80) return { status: "invalid" };
  const { data, error } = await supabase.rpc("service360_create_automation", {
    ...scope, p_name: name.trim(), p_event: event, p_action: action, p_target_priority: action === "set_priority" ? target : null,
  });
  if (error) return { status: "failed" };
  if (data !== "saved") return { status: data === "duplicate" ? "duplicate" : "invalid" };
  revalidatePath(`${service360Route(org)}/automations`);
  return { status: "saved" };
}

export async function toggleAutomation(org: string, language: Service360Locale, rule: string, enabled: boolean) {
  const { supabase } = await requireService360(org, "configure");
  const path = `${service360Route(org)}/automations`;
  const params = new URLSearchParams({ lang: isOption(LOCALES, language) ? language : "es" });
  if (!isService360Id(rule) || typeof enabled !== "boolean") {
    params.set("result", "invalid");
  } else {
    const { data, error } = await supabase.rpc("service360_toggle_automation", { p_org: org, p_rule: rule, p_enabled: enabled });
    params.set("result", error ? "failed" : data === "saved" ? "saved" : "invalid");
    if (!error && data === "saved") revalidatePath(path);
  }
  redirect(`${path}?${params}`);
}

export async function acknowledgeReminder(org: string, language: Service360Locale, ticket: string, event: string) {
  const { supabase } = await requireService360(org, "supervise");
  const path = `${service360Route(org)}/automations`;
  const params = new URLSearchParams({ lang: isOption(LOCALES, language) ? language : "es" });
  if (!isService360Id(ticket) || !isOption(SLA_AUTOMATION_EVENTS, event)) {
    params.set("result", "invalid");
  } else {
    const { data, error } = await supabase.rpc("service360_ack_automation_reminder", {
      p_org: org, p_ticket: ticket, p_event: event,
    });
    params.set("result", error ? "failed" : data === "saved" ? "saved" : "invalid");
    if (!error && data === "saved") revalidatePath(path);
  }
  redirect(`${path}?${params}#automation-reminders`);
}
