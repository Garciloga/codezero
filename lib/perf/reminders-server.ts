import "server-only";
import { createAdminSupabase } from "../admin";
import { sendGuestInvitation, guestMailConfigured, type GuestMail } from "./external-mail-server";

/**
 * Proceso diario de Desempeño (idempotente):
 * 1) recordatorios en bandeja a evaluadores internos con asignaciones pendientes (según la frecuencia del ciclo);
 * 2) recordatorios por correo a externos (rota el token: el enlace anterior deja de servir);
 * 3) alertas de vencimiento de objetivos; 4) vencimiento de créditos 360° no usados.
 */
export async function runPerformanceDaily() {
  const admin = createAdminSupabase();
  const out = { internal: 0, external: 0, externalSkipped: 0, planAlerts: 0, creditsExpired: 0, failed: 0 };
  const { data: due, error } = await admin.rpc("perf_reminders_due");
  if (error) throw new Error("PERF_REMINDERS_READ_FAILED");
  const rows = (due ?? []) as { assignment_id: string; reviewer_id: string; cycle_id: string; cycle_name: string; ends_on: string }[];
  const byReviewer = new Map<string, { ids: string[]; cycle: string; name: string; ends: string }>();
  for (const r of rows) {
    const k = `${r.reviewer_id}:${r.cycle_id}`;
    const e = byReviewer.get(k) ?? { ids: [], cycle: r.cycle_id, name: r.cycle_name, ends: r.ends_on };
    e.ids.push(r.assignment_id); byReviewer.set(k, e);
  }
  const today = new Date().toISOString().slice(0, 10);
  for (const [k, e] of byReviewer) {
    const reviewer = k.split(":")[0];
    const { error: nErr } = await admin.rpc("notify_in_app", {
      p_user: reviewer, p_dedupe: `perf-reminder:${e.cycle}:${reviewer}:${today}`, p_category: "review",
      p_title: `Tienes ${e.ids.length} evaluación(es) pendiente(s) en «${e.name}» (cierra el ${e.ends})`, p_href: `/desempeno?ciclo=${e.cycle}`,
    });
    if (nErr) { out.failed++; continue; }
    await admin.rpc("perf_reminders_mark", { p_ids: e.ids });
    out.internal++;
  }
  if (guestMailConfigured()) {
    const { data: ext } = await admin.rpc("perf_external_reminders_due");
    for (const id of (ext ?? []) as string[]) {
      const { data: rot } = await admin.rpc("perf_external_reminder_rotate", { p_invitation: id });
      if (!rot) { out.externalSkipped++; continue; }
      const res = await sendGuestInvitation(rot as GuestMail, "reminder");
      if (res === "queued") out.external++; else out.failed++;
    }
  }
  const { data: alerts } = await admin.rpc("perf_plan_alerts_run");
  out.planAlerts = Number(alerts ?? 0);
  const { data: expired } = await admin.rpc("perf_360_credit_expire");
  out.creditsExpired = Number(expired ?? 0);
  return out;
}
