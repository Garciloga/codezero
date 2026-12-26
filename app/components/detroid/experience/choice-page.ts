/** Bounded presentation of already-authorized current choice labels. Never
 * derives transitions, future outcomes or competency evidence. */
export type ChoiceLabel = {id: string; label: string};
export const CHOICE_PAGE_SIZE = 6;
export type ChoicePage = {
  items: ChoiceLabel[];
  total: number;
  page: number;
  pages: number;
  start: number;
  end: number;
  hasPrevious: boolean;
  hasNext: boolean;
};
export function projectChoicePage(
  choices: readonly ChoiceLabel[] | null | undefined,
  requestedPage: number,
  pageSize = CHOICE_PAGE_SIZE,
): ChoicePage {
  const total = Array.isArray(choices) ? choices.length : 0;
  const size = Number.isSafeInteger(pageSize) ? Math.max(1, Math.min(12, pageSize)) : CHOICE_PAGE_SIZE;
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Number.isSafeInteger(requestedPage)
    ? Math.min(pages - 1, Math.max(0, requestedPage)) : 0;
  const start = page * size;
  const end = Math.min(total, start + size);
  // Keep only labels already projected by the authorized public Journey.
  const items = (choices ?? []).slice(start, end).map(({id, label}) => ({id, label}));
  return {items, total, page, pages, start, end,
    hasPrevious: page > 0, hasNext: page < pages - 1};
}
