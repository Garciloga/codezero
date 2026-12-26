/**
 * BI read transport: no privileged DB client, no DB writes, no inferred zeros.
 * A fetchPage callback is supplied by the authenticated service layer.
 */
export const BI_PAGE_SIZE=1000;
export const BI_ROW_LIMIT=30000;
export const BI_MAX_READ_PAGES=96;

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
  // UUIDs are case-insensitive in PostgreSQL. Compare their canonical
  // textual forms without weakening strict tenant/UUID validation.
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if(typeof organizationId!=='string'||!uuid.test(organizationId)||
     !row||typeof row!=='object'||typeof row.organization_id!=='string'||
     !uuid.test(row.organization_id)||row.organization_id.toLowerCase()!==organizationId.toLowerCase())
    throw Error('TENANT_SCOPE_VIOLATION');
  return {
    organization_id:organizationId,
    day:row.day,
    segment:row.segment,
    metric:row.metric,
    value:normalizeBIValue(row.value)
  };
}
export async function collectBIRows(fetchPage,organizationId,{maxRows=BI_ROW_LIMIT,pageSize=BI_PAGE_SIZE,requireCount=false,maxPages=BI_MAX_READ_PAGES}={}){
 if(typeof fetchPage!=='function'||!organizationId)throw Error('INVALID_BI_READER');
 if(!Number.isSafeInteger(maxRows)||maxRows<1||maxRows>BI_ROW_LIMIT)throw Error('INVALID_BI_LIMIT');
 if(!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>BI_PAGE_SIZE)throw Error('INVALID_BI_PAGE_SIZE');
 if(typeof requireCount!=='boolean')throw Error('INVALID_BI_READER');
 if(!Number.isSafeInteger(maxPages)||maxPages<1||maxPages>BI_MAX_READ_PAGES)throw Error('INVALID_BI_PAGE_LIMIT');
 const all=[];
 let lastDay=null;
 const seen=new Set();
 let expectedTotal=null;
 let pageRequests=0;
 while(true){
   if(++pageRequests>maxPages)throw Error('BI_PAGE_LIMIT_EXCEEDED');
   // Query one additional row when the result hits the configured limit to
   // distinguish an exact-limit dataset from a silently truncated one.
   const requested=Math.min(pageSize,maxRows+1-all.length);
   if(requested<=0)throw Error('BI_ROW_LIMIT_EXCEEDED');
   const response=await fetchPage(all.length,requested);
   // Live PostgREST reads include an exact COUNT so a server-side rows cap
   // cannot masquerade as a complete last page.
   let fetched=response;
   if(!Array.isArray(response)){
     if(!response||typeof response!=='object'||!Array.isArray(response.rows))
       throw Error('INVALID_BI_PAGE');
     fetched=response.rows;
     if(!Number.isSafeInteger(response.count)||response.count<0)
       throw Error('INVALID_BI_TOTAL');
     if(expectedTotal===null)expectedTotal=response.count;
     else if(expectedTotal!==response.count)throw Error('BI_SOURCE_CHANGED');
   }else if(requireCount||expectedTotal!==null)throw Error('BI_COUNT_REQUIRED');
   if(fetched.length>requested)throw Error('INVALID_BI_PAGE');
   if(expectedTotal!==null&&expectedTotal>maxRows)throw Error('BI_ROW_LIMIT_EXCEEDED');
   // Guard chronology and uniqueness across pages. Text collation on the
   // SQL server is intentionally not presumed to match JavaScript sorting.
   for(const row of fetched){
     const normalized=normalizeBIRow(row,organizationId);
     if(typeof normalized.day!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(normalized.day)||
        typeof normalized.segment!=='string'||!/^[a-z0-9_-]{1,32}$/.test(normalized.segment)||
        typeof normalized.metric!=='string'||!/^[a-z0-9_]{1,40}$/.test(normalized.metric))
       throw Error('INVALID_BI_SORT_KEY');
     // PostgreSQL text collations can differ from JS code-point order.
     // Validate chronological order and tuple uniqueness, not text sort.
     if(lastDay!==null&&normalized.day<lastDay)throw Error('BI_PAGE_ORDER_VIOLATION');
     const key=normalized.day+'|'+normalized.segment+'|'+normalized.metric;
     if(seen.has(key))throw Error('BI_PAGE_ORDER_VIOLATION');
     seen.add(key);
     lastDay=normalized.day;
     all.push(normalized);
   }
   if(all.length>maxRows)throw Error('BI_ROW_LIMIT_EXCEEDED');
   if(expectedTotal!==null){
     if(all.length>expectedTotal)throw Error('BI_SOURCE_CHANGED');
     if(all.length===expectedTotal)return all;
     if(fetched.length===0)throw Error('BI_INCOMPLETE_PAGE');
     // A valid short page may reflect the PostgREST row cap: keep reading
     // until the exact authorized total is observed.
     continue;
   }
   if(fetched.length<requested)return all;
 }
}
