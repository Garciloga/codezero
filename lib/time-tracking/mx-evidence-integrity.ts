/**
 * Comprobaciones preventivas para el expediente electrónico de jornada MX.
 * Una jornada cerrada por el motor NO demuestra que exista una salida fichada.
 * Estos hallazgos no son una certificación STPS ni prueban que se cubrieron
 * turnos sin sesión; sólo verifican la evidencia disponible por sesión.
 */
export type MxEvidenceSession = {
  id: string;
  employee_id: string;
  work_date_local: string | null;
  clock_in_utc: string | null;
  clock_out_utc: string | null;
  state: string;
  requires_review: boolean | null;
  hr_review_blocked: boolean | null;
};
export type MxEvidencePunch = {
  work_session_id: string | null;
  punch_type: string;
  verdict: string;
};
export type MxEvidenceIssue =
  | "NO_ACCEPTED_CLOCK_IN"
  | "NO_ACCEPTED_CLOCK_OUT"
  | "AUTO_CLOSED_ANOMALY"
  | "PENDING_HUMAN_REVIEW"
  | "INVALID_SESSION_TIMES";
export type MxEvidenceFinding = {
  sessionId: string;
  employeeId: string;
  workDateLocal: string;
  issues: MxEvidenceIssue[];
};
export type MxEvidenceInspection = {
  sessionCount: number;
  flaggedSessionCount: number;
  issueCounts: Record<MxEvidenceIssue, number>;
  findings: MxEvidenceFinding[];
};

export function inspectMxAttendanceEvidence(
  sessions: readonly MxEvidenceSession[],
  punches: readonly MxEvidencePunch[]
): MxEvidenceInspection {
  const bySession = new Map<string, { entry: number; exit: number }>();
  for (const punch of punches) {
    if (punch.verdict !== "ACCEPTED" || !punch.work_session_id) continue;
    if (punch.punch_type !== "CLOCK_IN" && punch.punch_type !== "CLOCK_OUT") continue;
    const counts = bySession.get(punch.work_session_id) ?? { entry: 0, exit: 0 };
    if (punch.punch_type === "CLOCK_IN") counts.entry++;
    else counts.exit++;
    bySession.set(punch.work_session_id, counts);
  }
  const issueCounts: Record<MxEvidenceIssue, number> = {
    NO_ACCEPTED_CLOCK_IN: 0,
    NO_ACCEPTED_CLOCK_OUT: 0,
    AUTO_CLOSED_ANOMALY: 0,
    PENDING_HUMAN_REVIEW: 0,
    INVALID_SESSION_TIMES: 0,
  };
  const findings: MxEvidenceFinding[] = [];
  for (const session of sessions) {
    const counts = bySession.get(session.id);
    const issues: MxEvidenceIssue[] = [];
    if (!session.clock_in_utc || !counts?.entry) issues.push("NO_ACCEPTED_CLOCK_IN");
    if (!session.clock_out_utc || !counts?.exit) issues.push("NO_ACCEPTED_CLOCK_OUT");
    if (session.state === "AUTO_CLOSED_ANOMALY") issues.push("AUTO_CLOSED_ANOMALY");
    if (session.requires_review || session.hr_review_blocked) issues.push("PENDING_HUMAN_REVIEW");
    if (session.clock_in_utc && session.clock_out_utc &&
        Date.parse(session.clock_out_utc) <= Date.parse(session.clock_in_utc)) {
      issues.push("INVALID_SESSION_TIMES");
    }
    if (issues.length) {
      for (const issue of issues) issueCounts[issue]++;
      findings.push({
        sessionId: session.id,
        employeeId: session.employee_id,
        workDateLocal: session.work_date_local ?? "",
        issues,
      });
    }
  }
  findings.sort((a,b) => a.workDateLocal.localeCompare(b.workDateLocal) || a.sessionId.localeCompare(b.sessionId));
  return { sessionCount: sessions.length, flaggedSessionCount: findings.length, issueCounts, findings };
}

/** Reconciliación conservadora: un turno vencido sin sesión identificable debe revisarse.
 * Un permiso aprobado o cambio de turno podría justificarlo; nunca es infracción automática.
 */
export type MxEvidenceScheduledShift = {
  id: string;
  employeeId: string;
  workDateLocal: string;
  startUtc: string;
  endUtc: string;
  status: string;
};
export type MxShiftCoverageFinding = {
  shiftId: string;
  employeeId: string;
  workDateLocal: string;
  issue: "SCHEDULED_SHIFT_WITHOUT_SESSION";
};
export function inspectMxScheduledShiftCoverage(
  shifts: readonly MxEvidenceScheduledShift[],
  sessions: readonly (MxEvidenceSession & { scheduled_shift_id?: string | null })[],
  asOfUtc: string
): MxShiftCoverageFinding[] {
  const asOf = Date.parse(asOfUtc);
  if (!Number.isFinite(asOf)) throw new Error("INVALID_INSPECTION_AS_OF");
  const findings: MxShiftCoverageFinding[] = [];
  for (const shift of shifts) {
    if (shift.status !== "SCHEDULED" && shift.status !== "COVERED") continue;
    const start = Date.parse(shift.startUtc), end = Date.parse(shift.endUtc);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end > asOf) continue;
    const matched = sessions.some(s => s.employee_id === shift.employeeId &&
      (s.scheduled_shift_id === shift.id ||
       (s.work_date_local === shift.workDateLocal && s.clock_in_utc !== null &&
        Date.parse(s.clock_in_utc) >= start - 120 * 60_000 &&
        Date.parse(s.clock_in_utc) <= end)));
    if (!matched) findings.push({
      shiftId: shift.id, employeeId: shift.employeeId,
      workDateLocal: shift.workDateLocal, issue: "SCHEDULED_SHIFT_WITHOUT_SESSION"
    });
  }
  return findings.sort((a,b) => a.workDateLocal.localeCompare(b.workDateLocal) || a.shiftId.localeCompare(b.shiftId));
}
