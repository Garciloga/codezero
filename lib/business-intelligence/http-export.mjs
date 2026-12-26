import {parseBIQuery} from './query.mjs';
import {periodBounds} from './engine.mjs';
import {canExportDetail,liveSegmentsApproved} from './privacy.mjs';
import {csvReport,csvExecutiveSummary,csvTrendReport,xlsxReport} from './export.mjs';

// HTTP adapter for the authenticated server route. The caller MUST inject
// loadBIReport, which checks user/org permissions before producing any data.
const noCache={'Cache-Control':'private, no-store, max-age=0','Vary':'Cookie'};
function failure(code,status){
 return Response.json({error:code},{status,headers:noCache});
}
export async function handleBIExportRequest(request,organizationId,loadBIReport,env={}){
 const url=new URL(request.url);
 // Never silently accept a caller-supplied identity, team or unknown scope
 // parameter. This endpoint understands only explicit, documented BI filters.
 const allowed=new Set(['from','to','mode','segment','scope','format']);
 if([...url.searchParams.keys()].some(key=>!allowed.has(key)))
  return failure('INVALID_QUERY',400);
 if([...allowed].some(key=>url.searchParams.getAll(key).length>1))
  return failure('AMBIGUOUS_QUERY',400);
 const format=url.searchParams.get('format'),scope=url.searchParams.get('scope')??'summary';
 if(scope!=='summary'&&scope!=='detail'&&scope!=='trend')return failure('INVALID_SCOPE',400);
 if(format!=='csv'&&format!=='xlsx')return failure('INVALID_FORMAT',400);
 let query;
 try{query=parseBIQuery(Object.fromEntries(url.searchParams.entries()));}
 catch{return failure('INVALID_QUERY',400);}
 // Refuse disallowed live detail BEFORE querying any tenant data.
 // The loader still independently validates the session and organization.
 if(scope==='detail'&&!canExportDetail(query,liveSegmentsApproved(env,organizationId)))
  return failure('LIVE_DETAIL_NOT_APPROVED',403);
 try{
  const {report}=await loadBIReport(organizationId,query);
  const bounds=periodBounds(query.from,query.to);
  // Defense in depth: refuse mismatched tenant, source or any comparison
  // window field before emitting CSV or Excel. Never serialize inconsistent
  // period provenance from a stale/misconfigured report adapter.
  if(!report||typeof report.organizationId!=='string'||
     report.organizationId.toLowerCase()!==organizationId.toLowerCase()||
     report.source!==query.mode||
     report.bounds?.from!==bounds.from||report.bounds?.to!==bounds.to||
     report.bounds?.days!==bounds.days||
     report.bounds?.previousFrom!==bounds.previousFrom||
     report.bounds?.previousTo!==bounds.previousTo||
     report.selectedSegment!==query.segment)return failure('REPORT_UNAVAILABLE',503);
  const body=format==='csv'?(scope==='summary'?csvExecutiveSummary(report):scope==='trend'?csvTrendReport(report):csvReport(report)):xlsxReport(report,scope);
  const headers={
   'Content-Type':format==='csv'?'text/csv; charset=utf-8':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
   'Content-Disposition':'attachment; filename="garciloga-bi-'+report.source+'-'+scope+'-'+report.bounds.from+'-'+report.bounds.to+'.'+format+'"',
   ...noCache,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
  };
  return new Response(format==='csv'?body:new Uint8Array(body),{status:200,headers});
 }catch(error){
  const candidate=error?.status;
  const status=[400,403,404,413,503].includes(candidate)?candidate:503;
  return failure(status===404?'NOT_FOUND':'REPORT_UNAVAILABLE',status);
 }
}
