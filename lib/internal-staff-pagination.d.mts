export declare const STAFF_PAGE_SIZE: 25;
export declare function parseStaffPage(value: unknown): number;
export declare function staffPageWindow(page: number, total: number): {
  page: number;
  pages: number;
  offset: number;
  first: number;
  last: number;
  expected: number;
  hasPrevious: boolean;
  hasNext: boolean;
};
