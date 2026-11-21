"use server";

import { revalidatePath } from "next/cache";
import { performanceReviewsEnabled } from "../../../lib/perf/feature";
import { createServerSupabase } from "../../../lib/supabase-server";
import type { ActionResult } from "../../../lib/perf/types";

// Validation is light here; Postgres RPCs enforce admin, seats, 12-minimum, capacity and credits.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

const MESSAGES: Record<string, string> = {
  PERF360_FORBIDDEN: "Solo administradores con acceso a evaluaciones pueden gestionar ciclos 360°.",
  PERF360_BAD_INPUT: "Revisa el nombre y las fechas del ciclo.",
  PERF360_CYCLE_NOT_DRAFT_360: "Este ciclo ya no está en borrador.",
  PERF360_OVER_100_REQUIRES_MULTIPLE_CYCLES: "Un ciclo admite hasta 100 personas evaluadas. Divide el grupo en varios ciclos.",
  PERF360_SUBJECT_WITHOUT_SEAT: "Hay personas sin licencia activa de evaluaciones en el grupo.",
  PERF360_GROUP_MIN_12: "Un ciclo 360° necesita al menos 12 personas evaluadas con licencia activa.",
  PERF360_CREDIT_UNAVAILABLE: "El ciclo 360° disponible elegido ya no está disponible.",
  PERF360_CREDIT_PERIOD_MISMATCH: "El ciclo 360° disponible corresponde a otro año.",
  PERF360_CREDIT_CAPACITY_EXCEEDED: "El grupo supera la capacidad del paquete elegido.",
};
function fail(e: unknown): { ok: false; error: string } {
  const msg = (e as { message?: string })?.message ?? "";
  const code = Object.keys(MESSAGES).find((k) => msg.includes(k));
  return { ok: false, error: code ? MESSAGES[code] : "No se pudo completar la operación." };
}

export async function create360DraftCycle(input: {
  organizationId: string; name: string; startsOn: string; endsOn: string;
}): Promise<ActionResult<{ cycleId: string }>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  const name = input?.name?.trim() ?? "";
  if (!isUuid(input?.organizationId) || name.length < 2 || name.length > 120 ||
      !DATE.test(input?.startsOn) || !DATE.test(input?.endsOn) || input.endsOn < input.startsOn)
    return { ok: false, error: MESSAGES.PERF360_BAD_INPUT };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_360_create_draft_cycle", {
    p_org: input.organizationId, p_name: name, p_starts: input.startsOn, p_ends: input.endsOn,
  });
  if (error) return fail(error);
  revalidatePath("/desempeno/360");
  return { ok: true, data: { cycleId: data as string } };
}

export async function save360Roster(cycleId: string, subjectIds: string[]): Promise<ActionResult<{ count: number }>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(cycleId) || !Array.isArray(subjectIds) || subjectIds.length > 100 || !subjectIds.every(isUuid))
    return { ok: false, error: MESSAGES.PERF360_OVER_100_REQUIRES_MULTIPLE_CYCLES };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_360_set_roster", { p_cycle: cycleId, p_subjects: subjectIds });
  if (error) return fail(error);
  revalidatePath("/desempeno/360");
  return { ok: true, data: { count: Number(data) } };
}

export async function open360Cycle(cycleId: string, creditId: string): Promise<ActionResult> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(cycleId) || !isUuid(creditId)) return { ok: false, error: MESSAGES.PERF360_CREDIT_UNAVAILABLE };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("perf_360_open_cycle", { p_cycle: cycleId, p_credit: creditId });
  if (error) return fail(error);
  revalidatePath("/desempeno/360");
  revalidatePath("/desempeno");
  return { ok: true, data: undefined };
}

const CLAIM_REASONS: Record<string, string> = {
  plan_without_included_cycles: "Tu plan no incluye ciclos 360°. Puedes contratar un paquete de grupo.",
  yearly_allowance_used: "Ya usaste los ciclos 360° incluidos en tu plan este año.",
  no_active_contract: "Tu empresa no tiene un contrato activo.",
  evaluated_exceed_licensed_seats: "El grupo supera las licencias contratadas.",
  over_100_multiple_cycles: "Un ciclo admite hasta 100 personas evaluadas. Divide el grupo en varios ciclos.",
  subject_without_seat: "Hay personas sin licencia activa de evaluaciones en el grupo.",
  cycle_not_draft: "Este ciclo ya no está en borrador.",
  not_360: "Este ciclo no es 360°.",
};

// Uses a 360 cycle included in the company's plan (#747 catalog). The database counts the saved group.
export async function claimIncluded360(cycleId: string): Promise<ActionResult<{ remaining?: number }>> {
  if (!performanceReviewsEnabled()) return { ok: false, error: "Módulo no habilitado" };
  if (!isUuid(cycleId)) return { ok: false, error: MESSAGES.PERF360_CYCLE_NOT_DRAFT_360 };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("perf_360_claim_included_cycle", { p_cycle: cycleId });
  if (error) return (error.message ?? "").includes("360_GROUP_MIN_12") ? { ok: false, error: MESSAGES.PERF360_GROUP_MIN_12 } : fail(error);
  const r = data as { included: boolean; reason?: string; remaining?: number };
  if (!r.included) return { ok: false, error: CLAIM_REASONS[r.reason ?? ""] ?? "No se pudo usar un ciclo incluido." };
  revalidatePath("/desempeno/360"); revalidatePath("/desempeno");
  return { ok: true, data: { remaining: r.remaining } };
}
