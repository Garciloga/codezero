// One-time, authenticated-user-bound, local-only ticket draft consumption.
// A URL fragment is navigation intent, not an authorization mechanism.
// Always attempt to discard any stale draft, including invalid/foreign drafts.
import {NARA_TICKET_DRAFT_KEY,parseNaraTicketDraft} from './nara-ticket-draft.mjs';
import {isNaraDraftHandoff} from './nara-draft-intent.mjs';

export function consumeNaraTicketDraft(storage,hash,userId,now=Date.now()){
  let raw=null;
  try {
    // Never read private draft content on a generic ticket-page visit.
    if(isNaraDraftHandoff(hash))raw=storage.getItem(NARA_TICKET_DRAFT_KEY);
    // If deletion is denied, do not consume an item more than once.
    storage.removeItem(NARA_TICKET_DRAFT_KEY);
  }catch{
    return null;
  }
  return typeof raw==='string' ? parseNaraTicketDraft(raw,userId,now) : null;
}
