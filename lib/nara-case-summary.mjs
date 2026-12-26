// Nara 0.2: client-only, bounded preview of exactly what the user provided.
// Never includes account identifiers, company data, internal notes or credentials.
import {inferNaraRouting,NARA_MAX_TURNS} from './nara-dialogue.mjs';

export function createNaraCaseSummary(turns) {
  if(!Array.isArray(turns) || turns.length===0 || turns.length>NARA_MAX_TURNS ||
    turns.some(t=>typeof t!=='string' || !t.trim() || t.length>280)) return null;
  const clean=turns.map(t=>t.trim().replace(/\s+/g,' '));
  if(clean.some(t=>t.length>280)) return null;
  const routing=inferNaraRouting(clean);
  return Object.freeze({
    question:clean[0],
    details:Object.freeze(clean.slice(1)),
    routing
  });
}
