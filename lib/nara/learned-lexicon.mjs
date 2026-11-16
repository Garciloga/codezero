/**
 * Owner-approved learned language for Nara. Empty by default.
 *
 * `npm run nara:aprender` only PROPOSES entries (report + proposal file under
 * .cache/nara-learning/). Nothing reaches production until the owner copies an
 * approved entry here in a reviewed commit. Nothing in this file is private:
 * every entry is a public-vocabulary equivalence or a bounded ranking weight
 * derived from anonymous aggregate votes.
 *
 * SYNONYMS: [questionTerm, [equivalentTerms…]] using the same normalized,
 *   unaccented, lowercase words a person types (e.g. ['apagar',['silenciar']]).
 *   At most 5 equivalents per term. The engine stems them like any other term.
 * SOURCE_WEIGHTS: { 'https://garciloga.com/guias/slug': 0.9 }  (0.8 – 1.2 only)
 */
export const LEARNED_VERSION='2026-11-16.0';
export const LEARNED_SYNONYMS=Object.freeze([
  // ['apagar',['silenciar']],   ← example of an entry the owner could approve
]);
export const LEARNED_SOURCE_WEIGHTS=Object.freeze({
  // 'https://garciloga.com/guias/ejemplo': 0.9,
});
export const WEIGHT_MIN=0.8;
export const WEIGHT_MAX=1.2;
export const MAX_ALTERNATIVES=5;
