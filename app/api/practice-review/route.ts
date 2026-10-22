import {observeOperation} from "../../../lib/operation-observability";
import { workspaceUser } from "../../../lib/workspace-server";
import { trustedWorkspaceMutation, workspaceEnabled } from "../../../lib/workspace-sandbox";
import { validPracticeReview } from "../../../lib/practice-review";
/** AC-02: guarda un evento fechado de repaso; un reintento con el mismo requestId no duplica. */
async function handlePOST(req: Request) {
  const reply = (body: object, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (!workspaceEnabled() || (process.env.CODEZERO_PRACTICE_PREVIEW !== "1" && process.env.CODEZERO_ENVIRONMENT !== "production")) return reply({ error: "No disponible" },404);
  if (!trustedWorkspaceMutation(req, process.env.NEXT_PUBLIC_APP_URL)) return reply({ error: "Origen no permitido" },403);
  const session = await workspaceUser();
  if (!session) return reply({ error: "Inicia sesión con una cuenta activa" },401);
  const text = await req.text();
  if (text.length > 500) return reply({ error: "Solicitud demasiado grande" },413);
  let body;
  try { body = JSON.parse(text); } catch { return reply({ error: "JSON inválido" },400); }
  if (!validPracticeReview(body)) return reply({ error: "Evento inválido" },400);
  const { data, error } = await session.supabase.rpc("record_practice_review", { p_sample: body.sample, p_outcome: body.outcome, p_request: body.requestId });
  if (error) return reply({ error: error.code === "54000" ? "Demasiados registros hoy" : error.code === "23505" ? "Solicitud reutilizada" : "No se pudo guardar el repaso" }, error.code === "54000" ? 429 : error.code === "23505" ? 409 : 503);
  return reply({ id: data?.id, occurredAt: data?.occurred_at }, 200);
}

export const POST=observeOperation("progress",handlePOST,true);
