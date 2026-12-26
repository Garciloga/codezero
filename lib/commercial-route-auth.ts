import "server-only";
import { createServerSupabase } from "./supabase-server";
import { isTrustedBrowserRequest } from "./security";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
/** Usuario autenticado + (opcional) administrador activo de la empresa. La decisión se toma en BD (RLS / security definer). */
export async function commercialActor(req: Request, org: unknown, needAdmin: boolean, mutating: boolean) {
  if (mutating && !isTrustedBrowserRequest(req)) return { error: Response.json({ error: "INVALID_ORIGIN" }, { status: 403 }) } as const;
  if (!isUuid(org)) return { error: Response.json({ error: "INVALID_ORGANIZATION" }, { status: 400 }) } as const;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: Response.json({ error: "AUTH_REQUIRED" }, { status: 401 }) } as const;
  const { data: role } = await supabase.rpc("commercial_my_role", { p_org: org });
  const ok = role === "admin" || (!needAdmin && role === "member");
  // Respuesta idéntica para "no existe" y "no autorizado": no se filtra la existencia de otras empresas.
  if (ok !== true) return { error: Response.json({ error: "FORBIDDEN" }, { status: 403 }) } as const;
  return { supabase, user, org } as const;
}
export function parseSelection(v: unknown) {
  if (!Array.isArray(v) || v.length > 20) return null;
  const out = [];
  for (const s of v) { if (!s || typeof s.key !== "string" || !/^[a-z0-9_]{2,63}$/.test(s.key) || !Number.isSafeInteger(s.quantity)) return null; out.push({ key: s.key, quantity: s.quantity as number }); }
  return out;
}
