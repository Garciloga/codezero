"use server";
import { revalidatePath } from "next/cache";
import { createServerSupabase } from "../../../lib/supabase-server";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Alta de periodo de nómina. RLS exige administrador con el módulo y estado OPEN. */
export async function createPeriod(organizationId: string, startsOn: string, endsOn: string, payDate: string | null) {
  if (!DATE.test(startsOn) || !DATE.test(endsOn) || (payDate && !DATE.test(payDate))) return { ok: false as const, error: "Fechas inválidas." };
  if (endsOn < startsOn) return { ok: false as const, error: "El fin debe ser posterior al inicio." };
  const supabase = await createServerSupabase();
  const { error } = await supabase.from("tt_payroll_periods").insert({ organization_id: organizationId, starts_on: startsOn, ends_on: endsOn, pay_date: payDate || null });
  if (error) return { ok: false as const, error: error.code === "23505" ? "Ya existe un periodo con ese inicio." : error.code === "23514" ? "Un periodo no puede durar más de 31 días." : "No tienes permiso o el periodo no es válido." };
  revalidatePath("/asistencia/equipo");
  return { ok: true as const };
}
