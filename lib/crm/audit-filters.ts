import { CrmValidationError, crmUuid } from "./domain.ts";

export const CRM_AUDIT_ENTITIES = [
  "all",
  "crm_accounts","crm_contacts","crm_opportunities","crm_activities",
  "crm_tasks","crm_success_plans","crm_leads","crm_onboarding_milestones",
  "crm_adoption_observations","crm_customer_feedback",
] as const;
export const CRM_AUDIT_EVENTS = ["all","INSERT","UPDATE"] as const;

export type CrmAuditEntity = (typeof CRM_AUDIT_ENTITIES)[number];
export type CrmAuditEvent = (typeof CRM_AUDIT_EVENTS)[number];
export type CrmAuditFilters = {entity:CrmAuditEntity;event:CrmAuditEvent;page:number};

/** Allowlisted, bounded filters: never interpolate untrusted SQL or tenant IDs. */
export function crmAuditFilters(input: {
  entity?:unknown; event?:unknown; page?:unknown;
}): CrmAuditFilters {
  const entity = input.entity === undefined || input.entity === null || input.entity === ""
    ? "all" : input.entity;
  const event = input.event === undefined || input.event === null || input.event === ""
    ? "all" : input.event;
  if (typeof entity !== "string" || !CRM_AUDIT_ENTITIES.includes(entity as CrmAuditEntity)) {
    throw new CrmValidationError("entidad de auditoría inválida");
  }
  if (typeof event !== "string" || !CRM_AUDIT_EVENTS.includes(event as CrmAuditEvent)) {
    throw new CrmValidationError("evento de auditoría inválido");
  }
  const rawPage = input.page === undefined || input.page === null || input.page === "" ? "0" : input.page;
  if (typeof rawPage !== "string" || !/^(0|[1-9][0-9]{0,3})$/.test(rawPage)) {
    throw new CrmValidationError("página de auditoría inválida");
  }
  return {entity:entity as CrmAuditEntity,event:event as CrmAuditEvent,page:Number(rawPage)};
}

/** Reconstruct navigation from validated filters and the selected organization. */
export function crmAuditHref(org: string, filters: CrmAuditFilters): string {
  const id = crmUuid(org,"organización")!;
  const validated = crmAuditFilters({...filters,page:String(filters.page)});
  const params=new URLSearchParams({organization_id:id,page:String(validated.page)});
  if (validated.entity!=="all") params.set("entity",validated.entity);
  if (validated.event!=="all") params.set("event",validated.event);
  return "/crm/audit?"+params.toString();
}

/** CSV pages contain 500 rows, independent of the 50-row audit UI pages. */
export function crmAuditExportHref(
  org:string,filters:CrmAuditFilters,exportPage=0
):string {
  const id=crmUuid(org,"organización")!;
  const valid=crmAuditFilters({...filters,page:String(exportPage)});
  const params=new URLSearchParams({organization_id:id,report:"audit",page:String(valid.page)});
  if(valid.entity!=="all")params.set("entity",valid.entity);
  if(valid.event!=="all")params.set("event",valid.event);
  return "/api/crm/report?"+params.toString();
}
