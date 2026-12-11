"use server";

import { redirect } from "next/navigation";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { SLA_ALERT_KINDS, type SlaAlertKind } from "../../../../lib/service360/sla-alerts-copy";
import { isOption, isService360Id, LOCALES, PRIORITY, type Service360Locale } from "../../../../lib/service360/values";

export async function refreshSlaAlerts(org: string, language: Service360Locale, kind: SlaAlertKind) {
  const { supabase } = await requireService360(org, "supervise");
  const { data, error } = await supabase.rpc("service360_refresh_sla_alerts", { p_org: org });
  const params = new URLSearchParams({
    lang: isOption(LOCALES, language) ? language : "es",
    kind: isOption(SLA_ALERT_KINDS, kind) ? kind : "overdue",
    result: error ? "failed" : typeof data === "number" ? "refreshed" : "rateLimited",
  });
  redirect(`${service360Route(org)}/sla-alerts?${params}`);
}

export async function setEscalationRule(
  org: string, language: Service360Locale, enabled: boolean, form: FormData,
) {
  const { supabase } = await requireService360(org, "configure");
  const department = form.get("department");
  const priority = form.get("priority");
  const supervisor = form.get("supervisor");
  const minutes = form.get("minutes");
  const params = new URLSearchParams({ lang: isOption(LOCALES, language) ? language : "es", kind: "escalated" });
  if (!isService360Id(department) || !isOption(PRIORITY, priority) || (enabled &&
    (!isService360Id(supervisor) || typeof minutes !== "string" || !/^\d{1,5}$/.test(minutes) || Number(minutes) > 10080))) {
    params.set("result", "invalid");
  } else {
    const { data, error } = await supabase.rpc("service360_set_escalation_rule", {
      p_org: org, p_department: department, p_priority: priority, p_supervisor: enabled ? supervisor : null,
      p_minutes: enabled ? Number(minutes) : null, p_enabled: enabled,
    });
    params.set("result", error ? "failed" : data === "saved" ? "saved" : "invalid");
  }
  redirect(`${service360Route(org)}/sla-alerts?${params}`);
}
