// Ephemeral handoff between Nara and the authenticated support ticket form.
// Client-side hints are never authorization and cannot submit tickets.
export const NARA_TICKET_DRAFT_KEY = 'garciloga:nara-ticket-draft';
export const NARA_TICKET_DRAFT_TTL_MS = 20 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createNaraTicketDraft(userId, question, now = Date.now()) {
  if (typeof userId !== 'string' || !UUID.test(userId)
      || typeof question !== 'string' || !Number.isSafeInteger(now) || now < 0)
    return null;
  const clean = question.trim().replace(/\s+/g, ' ');
  if (!clean || clean.length > 280) return null;
  return JSON.stringify({version:1,userId,question:clean,createdAt:now});
}

export function parseNaraTicketDraft(raw, expectedUserId, now = Date.now()) {
  if (typeof raw !== 'string' || raw.length > 1024 ||
      typeof expectedUserId !== 'string' || !UUID.test(expectedUserId) ||
      !Number.isSafeInteger(now)) return null;
  let record;
  try { record = JSON.parse(raw); } catch { return null; }
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
      record.version !== 1 || record.userId !== expectedUserId ||
      typeof record.question !== 'string' ||
      !Number.isSafeInteger(record.createdAt) ||
      record.createdAt > now || now - record.createdAt > NARA_TICKET_DRAFT_TTL_MS)
    return null;
  const question = record.question.trim().replace(/\s+/g,' ');
  if (!question || question.length > 280) return null;
  return Object.freeze({
    subject: ('Consulta: ' + question).slice(0,180),
    description: 'Solicito ayuda con esta consulta:\n\n' + question +
      '\n\nLa revisé con Nara 0.1 y necesito atención del equipo de soporte.'
  });
}
