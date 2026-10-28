/** Defensive UI-only check for a publishable aggregate. Does not prove the
 * service ran complementary suppression across overlapping queries/cohorts.
 * Exposing a 1–4 numerator, remainder or omitted subpopulation can disclose
 * people even when the denominator itself is at least five.
 */
export const PRIVATE_CELL_THRESHOLD = 5;
const count = (value:unknown):value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;
export function publishableAggregateCounts(
  numerator:unknown, denominator:unknown, population:unknown,
):boolean {
  if (!count(numerator)||!count(denominator)||!count(population)||
      denominator > population||numerator > denominator)return false;
  // Both the positive and negative groups must be safely large.
  if (numerator < PRIVATE_CELL_THRESHOLD ||
      denominator - numerator < PRIVATE_CELL_THRESHOLD)return false;
  // A nonzero population excluded from the denominator is another subgroup.
  const excluded = population - denominator;
  return excluded === 0 || excluded >= PRIVATE_CELL_THRESHOLD;
}
