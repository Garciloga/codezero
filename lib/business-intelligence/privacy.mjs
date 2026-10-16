/** Read-only release guard: never expose live segment details without explicit privacy approval. */
export function liveSegmentsApproved(env,organizationId){
  // Never use one global release switch to authorize every tenant.
  if(typeof organizationId!=='string'||!/^[0-9a-f-]{36}$/i.test(organizationId))return false;
  if(env?.GARCILOGA_BI_SEGMENTS_APPROVED!=='1')return false;
  const allowed=String(env?.GARCILOGA_BI_SEGMENT_ORG_ALLOWLIST??'')
    .split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
  return allowed.includes(organizationId.toLowerCase());
}
export function canReadSegment({mode,segment},approved){
  return mode==='simulated'||segment==='all'||approved===true;
}
export function canExportDetail({mode},approved){
  return mode==='simulated'||approved===true;
}
export function restrictReport(report,approved){
  if(report.source!=='live'||approved===true)return report;
  if(report.selectedSegment!=='all')throw Error('LIVE_SEGMENTS_NOT_APPROVED');
  // The summary retains only all-organization metric totals. No segment
  // names, individual segment figures, or underlying rows enter RSC payloads.
  return {...report,segments:[],breakdown:[],observations:[]};
}

/** Public v1 read model carries only certified organization-level totals. */
export function assertLiveReadModelV1(rows){
 if(!Array.isArray(rows)||rows.some(r=>r?.segment!=='overall'))
  throw Error('LIVE_AGGREGATE_SCOPE_VIOLATION');
 return rows;
}

/** Re-check the effective organization and role even after companyContext.
 * A cross-tenant or stale context must never authorize the BI read path. */
export function canReadBIOrganization(context,organizationId){
 if(!context||context.manager!==true||typeof organizationId!=='string')return false;
 if(typeof context.company?.id!=='string'||context.company.id.toLowerCase()!==organizationId.toLowerCase())return false;
 if(!['owner','admin'].includes(context.membership?.role))return false;
 return typeof context.supabase?.from==='function';
}
