import { CrmValidationError, crmText, CRM_LIFECYCLES } from "./domain.ts";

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

export const CRM_SEARCH_LIFECYCLES = ["all",...CRM_LIFECYCLES] as const;
export const CRM_SEARCH_LEAD_STATUSES = ["all","new","qualified","disqualified","converted"] as const;

export type CrmLifecycleFilter = (typeof CRM_SEARCH_LIFECYCLES)[number];
export type CrmLeadStatusFilter = (typeof CRM_SEARCH_LEAD_STATUSES)[number];

export function crmLifecycleFilter(value: unknown): CrmLifecycleFilter {
  if (value === undefined || value === null || value === "") return "all";
  if (typeof value !== "string" || !CRM_SEARCH_LIFECYCLES.includes(value as CrmLifecycleFilter)) {
    throw new CrmValidationError("filtro de ciclo de vida inválido");
  }
  return value as CrmLifecycleFilter;
}
export function crmLeadStatusFilter(value: unknown): CrmLeadStatusFilter {
  if (value === undefined || value === null || value === "") return "all";
  if (typeof value !== "string" || !CRM_SEARCH_LEAD_STATUSES.includes(value as CrmLeadStatusFilter)) {
    throw new CrmValidationError("filtro de estado de lead inválido");
  }
  return value as CrmLeadStatusFilter;
}

export function crmSearchHref(
  org: string, term: string, page = 0,
  lifecycle: CrmLifecycleFilter = "all",
  leadStatus: CrmLeadStatusFilter = "all",
): string {
  // Validate inputs before constructing a navigation URL.
  if (!Number.isSafeInteger(page) || page < 0 || page > 9999) {
    throw new CrmValidationError("página de búsqueda inválida");
  }
  const validLifecycle = crmLifecycleFilter(lifecycle);
  const validStatus = crmLeadStatusFilter(leadStatus);
  const query = new URLSearchParams({ organization_id:org, q:crmSearchTerm(term), page:String(page) });
  if (validLifecycle !== "all") query.set("lifecycle",validLifecycle);
  if (validStatus !== "all") query.set("lead_status",validStatus);
  return "/crm/search?" + query.toString();
}
