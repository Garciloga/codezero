"use server";

import { redirect } from "next/navigation";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { SLA_ALERT_KINDS, type SlaAlertKind } from "../../../../lib/service360/sla-alerts-copy";
import { isOption, LOCALES, type Service360Locale } from "../../../../lib/service360/values";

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
