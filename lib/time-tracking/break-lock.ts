type BreakRule = { code: string; kind: string; minMinutes?: number; lockoutEarlyReturn?: boolean };

/** Mismo aviso que calcula el servidor (`computeShiftStatus`), para cuando la pausa se inicia sin conexión. */
export function offlineBreakLock(rules: BreakRule[], punch: { recordedAtUtc: string; breakCode?: unknown; breakKind?: unknown }) {
  const rule = rules.find(b => b.code === punch.breakCode) ?? rules.find(b => b.kind === punch.breakKind);
  if (!rule?.lockoutEarlyReturn || !rule.minMinutes) return [];
  return [{ code: "BREAK_LOCKOUT", severity: "INFO" as const, message: `Podrás regresar de tu descanso en ${rule.minMinutes} minutos.`,
    dueAtUtc: new Date(Date.parse(punch.recordedAtUtc) + rule.minMinutes * 60_000).toISOString() }];
}
