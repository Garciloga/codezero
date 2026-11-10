"use client";
/** Llamadas a /api/v1 de Time Tracking desde el navegador (mismo origen: la sesión viaja en cookies). */
const MESSAGES: Record<string, string> = {
  INVALID_OFFLINE_QUEUE_VERSION: "La versión de captura no es compatible. Actualiza la aplicación; las marcas pendientes se conservan.",
  ATTENDANCE_ACTOR_MISMATCH: "La sesión cambió. Recarga la página para registrar con tu cuenta actual. Las marcas pendientes se conservan.",
  PUNCH_ACTOR_REQUIRED: "No pudimos verificar la cuenta de origen. Actualiza la aplicación y reintenta; las marcas pendientes se conservan.",
  OFFLINE_QUEUE_UNREADABLE: "No podemos leer las marcas pendientes. No se han reemplazado; consulta con tu administrador.",
  RATE_LIMITED: "Demasiados intentos. Espera unos minutos.", MODULE_NOT_AVAILABLE: "Tu empresa no tiene activo el control de asistencia.",
  NOT_AN_EMPLOYEE: "No tienes ficha de empleado.", FORBIDDEN: "No tienes permiso para esta acción.", COMMENT_REQUIRED: "Agrega un comentario de al menos 5 caracteres.",
  MONTHLY_CORRECTION_LIMIT: "Llegaste al límite mensual de correcciones.", SESSION_REQUIRED: "Elige la jornada que quieres corregir.",
  INVALID_REQUESTED_AT: "La fecha debe ser de los últimos 31 días y no futura.", CORRECTION_BREAKS_SEQUENCE: "La corrección no encaja con las marcas existentes.",
  PENDING_ITEMS: "Hay anomalías pendientes o empleados sin aprobación.", BLOCKED_SESSIONS: "Hay jornadas abiertas o bloqueadas por RR. HH.",
  OVERRIDE_REASON_TOO_SHORT: "El motivo debe tener al menos 10 caracteres.", SIGNATURE_STALE: "Las horas cambiaron después de la firma del empleado.",
  EMPLOYEE_DISPUTED: "El empleado disputó el periodo.", NOTHING_TO_SIGN: "No hay jornadas calculadas en el periodo.",
  CONCURRENT_OPEN_SESSION: "Ya hay una jornada abierta.",
  TIMESHEET_APPROVED_REQUIRES_REJECTION: "La hoja ya fue aprobada; se debe retirar la aprobación antes de corregirla.",
  PERIOD_EDIT_GUARD_UNAVAILABLE: "No fue posible verificar el cierre y las firmas. No se aplicó ninguna corrección.",
  EMPLOYMENT_PERIOD_GUARD_UNAVAILABLE: "No fue posible verificar el contrato y el periodo. No se guardaron marcas.",
  PUNCH_OUTSIDE_EMPLOYMENT_CONTRACT: "Ese fichaje corresponde a un día fuera de tu contrato. Consulta con Recursos Humanos.",
  REOPEN_REASON_REQUIRED: "Para reabrir la hoja, escribe un motivo de 10 a 500 caracteres.",
  EMPLOYEE_REVIEW_REQUIRED: "El empleado debe revisar y volver a firmar antes de aprobar nuevamente.",
  TIMESHEET_NOT_APPROVED: "La hoja ya no está aprobada; actualiza la vista.",
  TIMESHEET_REOPEN_FAILED: "No fue posible reabrir la hoja. No se alteraron fichajes ni periodos.",
  PERIOD_LOCKED: "El periodo está cerrado y su historial no puede editarse directamente.", POLICY_INVALID: "La política de asistencia tiene un error; avisa a tu administrador.",
};
export const explain = (code: string | undefined) => (code && MESSAGES[code]) || "No se pudo completar. Intenta de nuevo.";
export async function postJson<T = Record<string, unknown>>(url: string, body: unknown): Promise<{ ok: true; data: T } | { ok: false; code: string; data?: Record<string, unknown> }> {
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
    const data = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, data: data as T } : { ok: false, code: (data as { error?: string }).error ?? `HTTP_${r.status}`, data };
  } catch { return { ok: false, code: "NETWORK" }; }
}
