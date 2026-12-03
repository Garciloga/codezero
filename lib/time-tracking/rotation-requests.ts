export const ROTATION_REQUEST_TYPES = {
  PERMISSION: "Permiso",
  VACATION: "Vacaciones",
  EMERGENCY: "Emergencia",
  SICK_LEAVE: "Incapacidad/enfermedad",
} as const;

export type RotationRequestType = keyof typeof ROTATION_REQUEST_TYPES;
export type RotationRequest = { employee_id: string; request_date: string; request_type: RotationRequestType };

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
