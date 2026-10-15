export type TrainingFormResult =
  | { status: "redirect"; location: string }
  | { status: "error"; message: string }
  | { status: "saved" | "uncertain"; message: string };

export function safeTrainingLocation(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/") || /[\\\u0000-\u0020]/.test(value)) return null;
  try {
    const url = new URL(value, "https://training.invalid");
    if (url.origin !== "https://training.invalid" || !["/role-training", "/role-training/review"].includes(url.pathname)) return null;
    return url.pathname + url.search + url.hash;
  } catch { return null; }
}

export function trainingSavedResponse(req: Request, destination: string): Response {
  if (req.headers.get("accept")?.includes("application/json")) return Response.json({ redirectTo: destination });
  return Response.redirect(new URL(destination, req.url), 303);
}

/** No persistence, automatic retries or provider details. The live form retains its fields. */
export async function sendTrainingForm(action: string, body: FormData, send: typeof fetch = fetch): Promise<TrainingFormResult> {
  if (!["/api/role-training", "/api/role-training/review"].includes(action)) return { status: "error", message: "No pudimos enviar este formulario." };
  try {
    const response = await send(action, { method: "POST", body, credentials: "same-origin", cache: "no-store", redirect: "error", headers: { accept: "application/json" } });
    const payload = await response.json().catch(() => null);
    if (response.ok) {
      const location = safeTrainingLocation(payload?.redirectTo);
      return location ? { status: "redirect", location } : { status: action.endsWith("/review") ? "uncertain" : "error", message: "No pudimos confirmar el guardado. Conserva esta página y comprueba el estado en otra pestaña antes de reintentar." };
    }
    if (["REVIEW_SAVED_STATUS_PENDING", "REVIEW_SAVED_SNAPSHOT_PENDING"].includes(payload?.error)) {
      return { status: "saved", message: "La revisión quedó guardada. Falta actualizar su estado o la comparación de competencias. Recarga para comprobarlo; no vuelvas a enviar la revisión." };
    }
    if (action.endsWith("/review") && response.status >= 500) return { status: "uncertain", message: "No pudimos confirmar la revisión. Conserva este formulario y comprueba su estado en otra pestaña antes de volver a enviar." };
    const message = response.status === 401 ? "Tu sesión caducó. Conserva esta página y vuelve a iniciar sesión en otra pestaña antes de reintentar."
      : response.status === 403 ? "No tienes permiso para guardar aquí. Tu respuesta sigue en este formulario."
      : response.status === 413 ? "El texto es demasiado largo. Acórtalo y vuelve a enviar."
      : response.status === 429 ? "Has enviado varias solicitudes. Espera un momento antes de reintentar."
      : payload?.error === "APPROVAL_CONFIG_BLOCKED" ? "Tu manager debe ajustar los revisores del proyecto antes de enviarlo. Tu respuesta sigue aquí."
      : response.status === 409 ? "No se pudo guardar por un conflicto de revisión o configuración. Tu respuesta sigue aquí; comprueba el estado antes de reintentar."
      : response.status === 400 ? "Revisa las respuestas, la rúbrica y los campos obligatorios. Tu texto sigue aquí."
      : "No pudimos guardar. Tu respuesta sigue aquí; revisa la conexión e inténtalo de nuevo.";
    return { status: "error", message };
  } catch {
    return action.endsWith("/review")
      ? { status: "uncertain", message: "Se interrumpió la conexión. La revisión podría haberse guardado. Conserva este formulario y comprueba su estado en otra pestaña antes de volver a enviar." }
      : { status: "error", message: "Se interrumpió la conexión y no pudimos confirmar el guardado. Tu respuesta sigue aquí. Reintenta sin recargar para conservar la misma solicitud." };
  }
}
