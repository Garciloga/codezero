import { CrmValidationError, crmText } from "./domain.ts";

/**
 * Bounded literal company-name search used by the CRM-only read page.
 * Excludes PostgREST/SQL LIKE wildcards rather than treating them as
 * caller-supplied query operators. The DB query MUST still scope org first.
 */
export function crmSearchTerm(value: unknown): string {
  const term = crmText(value, 80, "búsqueda");
  if (!term || !/^[\p{L}\p{M}\p{N} .&'’()\-]+$/u.test(term)) {
    throw new CrmValidationError("búsqueda: utiliza letras, números o puntuación de nombres empresariales");
  }
  return term;
}

export function crmSearchPattern(value: unknown): string {
  return "%" + crmSearchTerm(value) + "%";
}

export function crmSearchPage(value: unknown): number {
  if (value === undefined || value === null || value === "") return 0;
  if (typeof value !== "string" || !/^(0|[1-9][0-9]{0,3})$/.test(value)) {
    throw new CrmValidationError("página de búsqueda inválida");
  }
  return Number(value);
}

export function crmSearchHref(org: string, term: string, page = 0): string {
  const query = new URLSearchParams({ organization_id:org, q:crmSearchTerm(term), page:String(page) });
  return "/crm/search?" + query.toString();
}
