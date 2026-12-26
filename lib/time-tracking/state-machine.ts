/** Máquina de estados del turno. Única fuente de transiciones válidas para captura y cálculo. */
import type { BreakKind, PunchType, SessionState } from "./types.ts";

export type Transition = { ok: true; next: SessionState; implicitBreakEnd?: boolean } | { ok: false; code: "INVALID_TRANSITION" | "BREAK_KIND_REQUIRED" };

const CLOSED: SessionState[] = ["OUT_OF_SHIFT", "COMPLETED", "AUTO_CLOSED_ANOMALY"];

export function transition(state: SessionState, type: PunchType, breakKind?: BreakKind): Transition {
  if (CLOSED.includes(state)) return type === "CLOCK_IN" ? { ok: true, next: "WORKING" } : { ok: false, code: "INVALID_TRANSITION" };
  if (state === "WORKING") {
    if (type === "JOB_SWITCH") return { ok: true, next: "WORKING" };
    if (type === "CLOCK_OUT") return { ok: true, next: "COMPLETED" };
    if (type === "BREAK_START") {
      if (!breakKind) return { ok: false, code: "BREAK_KIND_REQUIRED" };
      return { ok: true, next: breakKind === "UNPAID_MEAL" ? "ON_MEAL" : "ON_BREAK" };
    }
    return { ok: false, code: "INVALID_TRANSITION" };
  }
  // ON_BREAK / ON_MEAL
  if (type === "BREAK_END") return { ok: true, next: "WORKING" };
  // Salida sin cerrar el descanso: se acepta, el descanso termina en la salida y se marca para revisión.
  if (type === "CLOCK_OUT") return { ok: true, next: "COMPLETED", implicitBreakEnd: true };
  return { ok: false, code: "INVALID_TRANSITION" };
}

/** Reproduce una secuencia completa; útil para reconstruir el estado y validar lotes offline. */
export function replay(start: SessionState, punches: { type: PunchType; breakKind?: BreakKind }[]) {
  let state = start; const errors: { index: number; code: string }[] = [];
  punches.forEach((p, index) => { const t = transition(state, p.type, p.breakKind); if (t.ok) state = t.next; else errors.push({ index, code: t.code }); });
  return { state, errors };
}
