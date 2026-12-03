// Client/server validation for staff transfers. The database re-checks everything.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = v => typeof v === 'string' && DAY.test(v) && Number.isFinite(Date.parse(v + 'T00:00:00Z'));
export const MAX_TRANSFER_BATCH = 100;

export function validTransferRequest(b) {
  const ids = Array.isArray(b?.employeeIds) ? b.employeeIds : [];
  if (ids.length < 1 || ids.length > MAX_TRANSFER_BATCH || !ids.every(x => typeof x === 'string' && UUID.test(x)) || new Set(ids).size !== ids.length)
    return { ok: false, error: 'INVALID_BATCH' };
  const branch = b.toBranchId || null, dept = b.toDepartmentId || null;
  if ((branch && !UUID.test(branch)) || (dept && !UUID.test(dept))) return { ok: false, error: 'INVALID_DESTINATION' };
  if (!branch && !dept) return { ok: false, error: 'DESTINATION_REQUIRED' };
  if (b.kind !== 'PERMANENT' && b.kind !== 'TEMPORARY') return { ok: false, error: 'INVALID_KIND' };
  if (!isDay(b.effectiveOn)) return { ok: false, error: 'INVALID_EFFECTIVE_DATE' };
  const ends = b.kind === 'TEMPORARY' ? b.endsOn : null;
  if (b.kind === 'TEMPORARY' && (!isDay(ends) || ends < b.effectiveOn)) return { ok: false, error: 'INVALID_END_DATE' };
  const reason = typeof b.reason === 'string' ? b.reason.trim() : '';
  if (reason.length < 5 || reason.length > 500) return { ok: false, error: 'REASON_REQUIRED' };
  return { ok: true, employeeIds: ids, toBranchId: branch, toDepartmentId: dept, kind: b.kind, effectiveOn: b.effectiveOn, endsOn: ends, reason };
}

const CODES = ['FORBIDDEN', 'INVALID_BATCH', 'DESTINATION_REQUIRED', 'INVALID_BRANCH', 'INVALID_DEPARTMENT', 'INVALID_KIND',
  'INVALID_EFFECTIVE_DATE', 'INVALID_END_DATE', 'REASON_REQUIRED', 'EMPLOYEE_INACTIVE', 'SAME_ASSIGNMENT', 'UNKNOWN_EMPLOYEE',
  'TRANSFER_OPEN', 'INVALID_DECISION', 'COMMENT_REQUIRED', 'COMMENT_TOO_LONG', 'NOT_FOUND', 'NOT_CANCELLABLE', 'ALREADY_DECIDED',
  'SELF_APPROVAL_FORBIDDEN'];
export const transferErrorCode = message => CODES.find(c => String(message ?? '').includes(c)) ?? 'FAILED';

export const TRANSFER_MESSAGES = {
  FORBIDDEN: 'No tienes permiso para esta acción.',
  INVALID_BATCH: 'Elige de 1 a 100 personas distintas.',
  INVALID_DESTINATION: 'El destino no es válido.',
  DESTINATION_REQUIRED: 'Elige una sucursal o un departamento de destino.',
  INVALID_BRANCH: 'La sucursal de destino no existe o está inactiva.',
  INVALID_DEPARTMENT: 'El departamento de destino no existe.',
  INVALID_KIND: 'Elige si es permanente o temporal.',
  INVALID_EFFECTIVE_DATE: 'La fecha de inicio debe estar entre 7 días atrás y un año adelante.',
  INVALID_END_DATE: 'Una transferencia temporal necesita fecha de fin igual o posterior al inicio y de hasta un año.',
  REASON_REQUIRED: 'Escribe el motivo (de 5 a 500 caracteres).',
  EMPLOYEE_INACTIVE: 'Alguna de las personas está inactiva.',
  SAME_ASSIGNMENT: 'Alguna de las personas ya está en ese destino.',
  UNKNOWN_EMPLOYEE: 'Alguna de las personas no pertenece a la empresa.',
  TRANSFER_OPEN: 'Alguna de las personas ya tiene una transferencia pendiente, programada o temporal en curso.',
  COMMENT_REQUIRED: 'Para rechazar, escribe el motivo (al menos 5 caracteres).',
  ALREADY_DECIDED: 'Ese lote ya fue decidido.',
  NOT_CANCELLABLE: 'Ese lote ya no se puede cancelar.',
  SELF_APPROVAL_FORBIDDEN: 'Otro responsable o administrador debe aprobar tu solicitud.',
  FAILED: 'No se pudo completar. Intenta de nuevo.',
};
