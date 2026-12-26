export const ROTATION_REQUEST_TYPES = {
  PERMISSION: "Permiso",
  VACATION: "Vacaciones",
  EMERGENCY: "Emergencia",
  SICK_LEAVE: "Incapacidad/enfermedad",
} as const;

// En celular, la celda del calendario mide unos 45 px: el nombre completo se parte en varias líneas.
export const ROTATION_REQUEST_SHORT = {
  PERMISSION: "Perm.",
  VACATION: "Vac.",
  EMERGENCY: "Emerg.",
  SICK_LEAVE: "Incap.",
} as const satisfies Record<keyof typeof ROTATION_REQUEST_TYPES, string>;

export type RotationRequestType = keyof typeof ROTATION_REQUEST_TYPES;
export type RotationRequest = { id: string; employee_id: string; request_date: string; request_type: RotationRequestType };

export function isRotationRequestType(value: string): value is RotationRequestType {
  return Object.hasOwn(ROTATION_REQUEST_TYPES, value);
}

export function isRotationRequestDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export function summarizeRotationRequests(requests: readonly RotationRequest[]) {
  const byDate = new Map<string, RotationRequest[]>();
  const byEmployee = new Map<string, number>();
  const byType: Record<RotationRequestType, number> = { PERMISSION: 0, VACATION: 0, EMERGENCY: 0, SICK_LEAVE: 0 };
  for (const request of requests) {
    const date = byDate.get(request.request_date) ?? [];
    date.push(request);
    byDate.set(request.request_date, date);
    byEmployee.set(request.employee_id, (byEmployee.get(request.employee_id) ?? 0) + 1);
    byType[request.request_type]++;
  }
  return { byDate, byEmployee, byType };
}

export type RotationCoverageAlert = { date: string; scheduled: number; remaining: number; absent: string[]; available: string[]; urgent: boolean };

/**
 * Días que quedarían por debajo del mínimo si faltan las personas con solicitud.
 * Solo cuenta a quien sí tiene turno ese día. Es un aviso para planear: no aprueba ausencias ni mueve turnos.
 */
export function rotationCoverageAlerts(
  days: readonly { date: string; closed: boolean; onDuty: string[] }[],
  requestsByDate: ReadonlyMap<string, readonly RotationRequest[]>,
  memberIds: readonly string[],
  minCoverage: number,
): RotationCoverageAlert[] {
  return days.flatMap(day => {
    const requests = requestsByDate.get(day.date) ?? [];
    if (day.closed || !requests.length) return [];
    const requesting = new Set(requests.map(request => request.employee_id));
    const absent = day.onDuty.filter(id => requesting.has(id));
    const remaining = day.onDuty.length - absent.length;
    if (!absent.length || remaining >= minCoverage) return [];
    return [{
      date: day.date, scheduled: day.onDuty.length, remaining, absent,
      available: memberIds.filter(id => !day.onDuty.includes(id) && !requesting.has(id)),
      urgent: requests.some(request => absent.includes(request.employee_id) && (request.request_type === "EMERGENCY" || request.request_type === "SICK_LEAVE")),
    }];
  });
}
