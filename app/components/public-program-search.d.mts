export type SearchableProgram = { key: string; title: string; searchTerms?: string };
export function normalizeProgramQuery(value: unknown): string;
export function filterProgramCatalog<T extends SearchableProgram>(programs: readonly T[], query: string): T[];
