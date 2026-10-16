/**
 * BI read transport: no privileged DB client, no DB writes, no inferred zeros.
 * A fetchPage callback is supplied by the authenticated service layer.
 */
export const BI_PAGE_SIZE=1000;
export const BI_ROW_LIMIT=30000;

export function normalizeBIValue(raw){
  if(typeof raw==='number'){
    if(Number.isSafeInteger(raw)&&raw>=0)return raw;
    throw Error('INVALID_BI_VALUE');
  }
  // PostgreSQL bigint may be emitted as a decimal string by an adapter.
  // Number(null), Number(''), Number('1e3') must never become valid counts.
  if(typeof raw!=='string'||!/^(0|[1-9][0-9]*)$/.test(raw))throw Error('INVALID_BI_VALUE');
  const number=Number(raw);
  if(!Number.isSafeInteger(number))throw Error('INVALID_BI_VALUE');
  return number;
}
export function normalizeBIRow(row,organizationId){
  if(!row||typeof row!=='object'||row.organization_id!==organizationId)throw Error('TENANT_SCOPE_VIOLATION');
  return {
    organization_id:organizationId,
    day:row.day,
    segment:row.segment,
    metric:row.metric,
    value:normalizeBIValue(row.value)
  };
}
export async function collectBIRows(fetchPage,organizationId,{maxRows=BI_ROW_LIMIT,pageSize=BI_PAGE_SIZE}={}){
 if(typeof fetchPage!=='function'||!organizationId)throw Error('INVALID_BI_READER');
 if(!Number.isSafeInteger(maxRows)||maxRows<1||maxRows>BI_ROW_LIMIT)throw Error('INVALID_BI_LIMIT');
 if(!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>BI_PAGE_SIZE)throw Error('INVALID_BI_PAGE_SIZE');
 const all=[];
 while(true){
   // Query one additional row when the result hits the configured limit to
   // distinguish an exact-limit dataset from a silently truncated one.
   const requested=Math.min(pageSize,maxRows+1-all.length);
   if(requested<=0)throw Error('BI_ROW_LIMIT_EXCEEDED');
   const fetched=await fetchPage(all.length,requested);
   if(!Array.isArray(fetched)||fetched.length>requested)throw Error('INVALID_BI_PAGE');
   for(const row of fetched)all.push(normalizeBIRow(row,organizationId));
   if(all.length>maxRows)throw Error('BI_ROW_LIMIT_EXCEEDED');
   if(fetched.length<requested)return all;
 }
}
