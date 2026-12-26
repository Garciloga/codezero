import { observeOperation } from "../../../lib/operation-observability";
import { createAdminSupabase } from "../../../lib/admin";
import { workspaceUser } from "../../../lib/workspace-server";
import { trustedWorkspaceMutation, workspaceEnabled } from "../../../lib/workspace-sandbox";
import { hasOpportunitiesAccess, opportunitiesEnabled } from "../../../lib/opportunities-server";
import { MAX_RECORDS, PROFILE_FIELDS, cleanFields, cleanRecord, toCsv } from "../../../lib/opportunities";

const reply = (body: object, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function gate(req: Request, mutation: boolean): Promise<{ error: Response } | { userId: string }> {
  if (!workspaceEnabled() || !opportunitiesEnabled()) return { error: reply({ error: "No disponible" }, 404) };
  if (mutation && !trustedWorkspaceMutation(req, process.env.NEXT_PUBLIC_APP_URL)) return { error: reply({ error: "Origen no permitido" }, 403) };
  const session = await workspaceUser();
  if (!session) return { error: reply({ error: "Inicia sesión con una cuenta activa" }, 401) };
  if (!(await hasOpportunitiesAccess(session))) return { error: reply({ error: "Mis oportunidades es un módulo premium" }, 402) };
  return { userId: session.user.id };
}

async function handleGET(req: Request) {
  const g = await gate(req, false); if ("error" in g) return g.error;
  const admin = createAdminSupabase();
  const [profile, records] = await Promise.all([
    admin.from("opportunity_profiles").select("data").eq("user_id", g.userId).maybeSingle(),
    admin.from("opportunity_records").select("id,kind,data,created_at,updated_at").eq("user_id", g.userId).order("updated_at", { ascending: false }).limit(MAX_RECORDS),
  ]);
  if (profile.error || records.error) return reply({ error: "No se pudo cargar tu información" }, 503);
  if (new URL(req.url).searchParams.get("format") === "csv")
    return new Response("﻿" + toCsv(records.data ?? []), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="mis-oportunidades.csv"', "Cache-Control": "no-store" } });
  return reply({ profile: profile.data?.data ?? null, records: records.data ?? [] }, 200);
}

/** Actions: saveProfile | create | update | remove. Every change appends a dated entry to the record history. */
async function handlePOST(req: Request) {
  const g = await gate(req, true); if ("error" in g) return g.error;
  const text = await req.text(); if (text.length > 20000) return reply({ error: "Solicitud demasiado grande" }, 413);
  let body: { action?: unknown; id?: unknown; kind?: unknown; data?: unknown };
  try { body = JSON.parse(text); } catch { return reply({ error: "JSON inválido" }, 400); }
  const admin = createAdminSupabase(); const now = new Date().toISOString();
  try {
    if (body.action === "saveProfile") {
      const data = cleanFields(PROFILE_FIELDS, body.data);
      const { error } = await admin.from("opportunity_profiles").upsert({ user_id: g.userId, data, updated_at: now });
      if (error) throw error; return reply({ profile: data }, 200);
    }
    if (body.action === "create") {
      const { count } = await admin.from("opportunity_records").select("id", { count: "exact", head: true }).eq("user_id", g.userId);
      if ((count ?? 0) >= MAX_RECORDS) return reply({ error: "Llegaste al límite de registros" }, 409);
      const rec = cleanRecord(body.kind, body.data);
      const { data, error } = await admin.from("opportunity_records").insert({ user_id: g.userId, kind: rec.kind, data: rec.data, history: [{ at: now, action: "create" }] }).select("id,kind,data,created_at,updated_at").single();
      if (error) throw error; return reply({ record: data }, 200);
    }
    if (body.action === "update" || body.action === "remove") {
      if (typeof body.id !== "string" || !UUID.test(body.id)) return reply({ error: "Registro inválido" }, 400);
      const { data: current, error: readError } = await admin.from("opportunity_records").select("kind,data,history").eq("id", body.id).eq("user_id", g.userId).maybeSingle();
      if (readError) throw readError; if (!current) return reply({ error: "No encontrado" }, 404);
      if (body.action === "remove") {
        const { error } = await admin.from("opportunity_records").delete().eq("id", body.id).eq("user_id", g.userId);
        if (error) throw error; return reply({ removed: body.id, previous: { kind: current.kind, data: current.data } }, 200);
      }
      const rec = cleanRecord(current.kind, body.data);
      const history = [...(Array.isArray(current.history) ? current.history : []), { at: now, action: "update", status: rec.data.status ?? null, stage: rec.data.stage ?? null }].slice(-50);
      const { data, error } = await admin.from("opportunity_records").update({ data: rec.data, history, updated_at: now }).eq("id", body.id).eq("user_id", g.userId).select("id,kind,data,created_at,updated_at").single();
      if (error) throw error; return reply({ record: data }, 200);
    }
    return reply({ error: "Acción inválida" }, 400);
  } catch (e) {
    const code = e instanceof Error ? e.message : "";
    if (/^[A-Z_]+$/.test(code)) return reply({ error: "Revisa los datos del formulario", code }, 400);
    return reply({ error: "No se pudo guardar" }, 503);
  }
}

export const GET = observeOperation("progress", handleGET, true);
export const POST = observeOperation("progress", handlePOST, true);
