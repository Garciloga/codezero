// Validation and messages for the rehire flow. The database re-checks everything.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const REHIRE_ROLES = ['learner', 'supervisor', 'manager'];
const KNOWN = ['FORBIDDEN', 'INVALID_ROLE', 'INVALID_JOB_TITLE', 'INVALID_START', 'NOT_A_FORMER_EMPLOYEE', 'ALREADY_ACTIVE', 'OWNER',
  'NO_VERIFIED_EMAIL', 'REHIRE_PENDING', 'CONTRACT_STILL_OPEN', 'START_BEFORE_DEPARTURE', 'SEAT_LIMIT', 'NO_ACTIVE_CONTRACT',
  'INVITATION_EXISTS', 'NOT_FOUND', 'NOT_PENDING'];

export function validRehireInput({ userId, startDate, jobTitle, role }) {
  if (typeof userId !== 'string' || !UUID.test(userId)) return { ok: false, error: 'invalid' };
  if (typeof startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !Number.isFinite(Date.parse(startDate + 'T00:00:00Z')))
    return { ok: false, error: 'invalid_start' };
  const title = typeof jobTitle === 'string' ? jobTitle.trim() : '';
  if (title.length < 2 || title.length > 160) return { ok: false, error: 'invalid_job_title' };
  const r = role == null || role === '' ? 'learner' : role;
  if (!REHIRE_ROLES.includes(r)) return { ok: false, error: 'invalid_role' };
  return { ok: true, userId, startDate, jobTitle: title, role: r };
}

/** Database error message → lowercase result code for the page. Unknown errors stay generic. */
export function rehireErrorCode(message) {
  const found = KNOWN.find(code => String(message ?? '').includes(code));
  return found ? found.toLowerCase() : 'failed';
}

export const REHIRE_MESSAGES = {
  started_queued: 'Invitación de recontratación enviada. El nuevo periodo se abre cuando la persona la acepte.',
  started_prepared: 'Recontratación registrada. El correo automático no está activo: comparte el enlace de invitación que aparece en «Invitar personas».',
  started_failed: 'Recontratación registrada, pero el correo no se envió. Reintenta el envío desde «Invitar personas».',
  started_unavailable: 'Recontratación registrada, pero no se pudo enviar el correo. Reintenta el envío desde «Invitar personas».',
  cancelled: 'Recontratación cancelada y su invitación revocada.',
  invalid: 'Revisa los datos e intenta de nuevo.',
  invalid_start: 'La fecha de inicio debe ser válida y estar entre 30 días atrás y 90 días adelante.',
  invalid_job_title: 'Escribe el puesto (de 2 a 160 caracteres).',
  invalid_role: 'Elige Colaborador, Supervisor o Gerente.',
  forbidden: 'Solo el responsable o un administrador de la empresa puede recontratar.',
  not_a_former_employee: 'Esa persona no tiene historial en esta empresa.',
  already_active: 'La persona ya está activa en la empresa.',
  owner: 'No se puede recontratar al responsable de la compañía.',
  no_verified_email: 'La persona no tiene un correo verificado en su cuenta.',
  rehire_pending: 'Ya hay una recontratación pendiente para esta persona.',
  contract_still_open: 'Su contrato anterior sigue abierto en esa fecha. Elige una fecha posterior al término del contrato.',
  start_before_departure: 'La fecha de inicio debe ser posterior a su última baja.',
  seat_limit: 'No hay licencias disponibles. Libera o amplía licencias antes de recontratar.',
  no_active_contract: 'La empresa no tiene un contrato vigente.',
  invitation_exists: 'Ya existe una invitación pendiente para ese correo con otro rol. Revócala desde «Invitar personas».',
  not_found: 'No se encontró la recontratación.',
  not_pending: 'La recontratación ya no está pendiente.',
  rate_limited: 'Hiciste demasiados intentos. Espera unos minutos.',
  failed: 'No se pudo completar. Intenta de nuevo.',
};
