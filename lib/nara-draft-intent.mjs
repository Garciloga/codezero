// One-time ticket-draft handoff requires explicit user navigation from Nara.
// The fragment contains no ticket contents and never authorizes server access.
// Ordinary visits to /help/tickets must discard an abandoned browser draft.
export const NARA_TICKET_DRAFT_FRAGMENT='#nara-draft';

export function isNaraDraftHandoff(hash){
  return typeof hash==='string' && hash===NARA_TICKET_DRAFT_FRAGMENT;
}
