// Guarded, one-time browser handoff from Nara into the existing human-support form.
// No API calls, no server writes, and no automatic ticket creation.
// The caller must redirect ONLY when this function confirms the local draft is readable.
import {createNaraTicketDraft,parseNaraTicketDraft,NARA_TICKET_DRAFT_KEY} from './nara-ticket-draft.mjs';
import {inspectNaraSensitiveDetails} from './nara-privacy-check.mjs';

const STAGED=Object.freeze({ok:true,reason:null});
const UNAVAILABLE=Object.freeze({ok:false,reason:'unavailable'});
const INVALID=Object.freeze({ok:false,reason:'invalid'});
const SENSITIVE=Object.freeze({ok:false,reason:'sensitive'});

export function stageNaraTicketHandoff(storage,userId,summary,now) {
  const clear=()=>{
    try { storage?.removeItem(NARA_TICKET_DRAFT_KEY); } catch {}
  };
  // A previously staged draft must not survive a new handoff attempt.
  clear();
  if(!summary || typeof summary!=='object' || !Array.isArray(summary.details) ||
     typeof summary.question!=='string')return INVALID;
  const messages=[summary.question,...summary.details];
  if(inspectNaraSensitiveDetails(messages).length>0)return SENSITIVE;
  const raw=createNaraTicketDraft(userId,summary.question,now,{
    details:[...summary.details],
    category:summary.routing?.category??null,
    affectedModule:summary.routing?.affectedModule??null
  });
  if(!raw || !parseNaraTicketDraft(raw,userId,now))return INVALID;
  try {
    storage.setItem(NARA_TICKET_DRAFT_KEY,raw);
    if(storage.getItem(NARA_TICKET_DRAFT_KEY)!==raw){
      clear();
      return UNAVAILABLE;
    }
    return STAGED;
  } catch {
    clear();
    return UNAVAILABLE;
  }
}
