export const STAFF_PAGE_SIZE = 25;

// Query parameters are untrusted input; reject negatives, fractional values and long strings.
export function parseStaffPage(value) {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,5}$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) ? page : 1;
}

export function staffPageWindow(page, total) {
  if (!Number.isSafeInteger(total) || total < 0) throw new Error('INVALID_STAFF_COUNT');
  const pages = Math.max(1, Math.ceil(total / STAFF_PAGE_SIZE));
  const current = Math.min(Math.max(1, Number.isSafeInteger(page) ? page : 1), pages);
  return {
    page: current,
    pages,
    offset: (current - 1) * STAFF_PAGE_SIZE,
    first: total === 0 ? 0 : (current - 1) * STAFF_PAGE_SIZE + 1,
    last: Math.min(total, current * STAFF_PAGE_SIZE),
    // Filas que debe traer esta página; con el equipo vacío son cero, no una.
    expected: Math.min(total, current * STAFF_PAGE_SIZE) - (total === 0 ? 0 : (current - 1) * STAFF_PAGE_SIZE),
    hasPrevious: current > 1,
    hasNext: current < pages,
  };
}
