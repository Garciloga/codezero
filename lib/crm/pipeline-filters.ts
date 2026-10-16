import { CrmValidationError, crmUuid, CRM_STAGES, CRM_OPPORTUNITY_TYPES } from "./domain.ts";

export const CRM_PIPELINE_STAGES = ["all",...CRM_STAGES] as const;
export const CRM_PIPELINE_TYPES = ["all",...CRM_OPPORTUNITY_TYPES] as const;
export const CRM_PIPELINE_CURRENCIES = ["all","MXN","USD"] as const;
export type CrmPipelineStage = (typeof CRM_PIPELINE_STAGES)[number];
export type CrmPipelineType = (typeof CRM_PIPELINE_TYPES)[number];
export type CrmPipelineCurrency = (typeof CRM_PIPELINE_CURRENCIES)[number];

function filter<T extends string>(value: unknown, values: readonly T[], label: string): T {
  if (value === undefined || value === null || value === "") return values[0];
  if (typeof value !== "string" || !values.includes(value as T)) {
    throw new CrmValidationError(label + ": valor inválido");
  }
  return value as T;
}

export function crmPipelineFilters(input: {
  stage?: unknown; type?: unknown; currency?: unknown; page?: unknown;
}) {
  const stage=filter(input.stage,CRM_PIPELINE_STAGES,"etapa");
  const type=filter(input.type,CRM_PIPELINE_TYPES,"tipo");
  const currency=filter(input.currency,CRM_PIPELINE_CURRENCIES,"moneda");
  const page=input.page===undefined || input.page===null || input.page===""
    ? 0 : Number(input.page);
  if (typeof input.page !== "undefined" && input.page !== null && input.page !== ""
    && (typeof input.page !== "string" || !/^(0|[1-9][0-9]{0,3})$/.test(input.page))) {
    throw new CrmValidationError("página inválida");
  }
  if (!Number.isSafeInteger(page) || page<0 || page>9999) {
    throw new CrmValidationError("página inválida");
  }
  return {stage,type,currency,page};
}

export function crmPipelineHref(
  organizationId: string,
  filters: ReturnType<typeof crmPipelineFilters>
): string {
  const org=crmUuid(organizationId,"organización",true)!;
  const checked=crmPipelineFilters({...filters,page:String(filters.page)});
  const params=new URLSearchParams({organization_id:org,page:String(checked.page)});
  if(checked.stage!=="all")params.set("stage",checked.stage);
  if(checked.type!=="all")params.set("type",checked.type);
  if(checked.currency!=="all")params.set("currency",checked.currency);
  return "/crm/pipeline?"+params.toString();
}
