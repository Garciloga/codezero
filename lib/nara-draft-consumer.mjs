// One-time, authenticated-user-bound, local-only ticket draft consumption.
// A URL fragment is navigation intent, not an authorization mechanism.
// Always attempt to discard any stale draft, including invalid/foreign drafts.
import {NARA_TICKET_DRAFT_KEY,parseNaraTicketDraft} from './nara-ticket-draft.mjs';
import {isNaraDraftHandoff} from './nara-draft-intent.mjs';

const NOT_REQUESTED=Object.freeze({status:'not-requested',draft:null});
const UNAVAILABLE=Object.freeze({status:'unavailable',draft:null});

export function takeNaraTicketDraft(storage,hash,userId,now=Date.now()){
  const requested=isNaraDraftHandoff(hash);
  let raw=null;
  try {
    // Never read private draft content on a generic ticket-page visit.
    if(isNaraDraftHandoff(hash))raw=storage.getItem(NARA_TICKET_DRAFT_KEY);
    // If deletion is denied, do not consume an item more than once.
    storage.removeItem(NARA_TICKET_DRAFT_KEY);
  }catch{
    return requested?UNAVAILABLE:NOT_REQUESTED;
  }
  if(!requested)return NOT_REQUESTED;
  const draft=typeof raw==='string' ? parseNaraTicketDraft(raw,userId,now) : null;
  return draft?Object.freeze({status:'ready',draft}):UNAVAILABLE;
}

// Preserve the original pure helper for existing callers and tests.
export function consumeNaraTicketDraft(storage,hash,userId,now=Date.now()){
  return takeNaraTicketDraft(storage,hash,userId,now).draft;
}
