/** Read-only release guard: never expose live segment details without explicit privacy approval. */
export function liveSegmentsApproved(env){
  return env?.GARCILOGA_BI_SEGMENTS_APPROVED==='1';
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
