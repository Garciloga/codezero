// Domain-local validation contract; feature activation remains sandbox-only.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SUPPORT_REPLAY_ACTIONS = Object.freeze(['customer_reply','operator_reply','operator_note']);

export function prepareSupportReplay(action, requestId, body, status) {
  if (!SUPPORT_REPLAY_ACTIONS.includes(action)) throw new TypeError('INVALID_ACTION');
  if (typeof requestId !== 'string' || !UUID.test(requestId)) throw new TypeError('INVALID_REQUEST_ID');
  if (typeof body !== 'string' || body.trim().length < 1 || body.trim().length > 8000)
    throw new TypeError('INVALID_BODY');
  const payload = {body: body.trim()};
  if (action === 'operator_reply') {
    if (status !== 'waiting_user' && status !== 'in_progress') throw new TypeError('INVALID_STATUS');
    payload.status = status;
  } else if (status !== undefined && status !== null) {
    throw new TypeError('INVALID_STATUS');
  }
  return Object.freeze({action, requestId: requestId.toLowerCase(), payload: Object.freeze(payload)});
}
