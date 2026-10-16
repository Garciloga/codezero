import {loadBIReport,parseBIQuery,BIRequestError} from '../../../../../lib/business-intelligence/source';
import {csvReport,csvExecutiveSummary,xlsxReport} from '../../../../../lib/business-intelligence/export.mjs';
import {canExportDetail,liveSegmentsApproved} from '../../../../../lib/business-intelligence/privacy.mjs';

export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId}=await params;
 const url=new URL(request.url);
 // Reject parameter pollution rather than silently taking the last conflicting filter.
 if(['from','to','mode','segment','scope','format'].some(key=>url.searchParams.getAll(key).length>1))
  return Response.json({error:'AMBIGUOUS_QUERY'},{status:400,headers:{'Cache-Control':'no-store'}});
 const format=url.searchParams.get('format');
 const scope=url.searchParams.get('scope')??'summary';
 if(scope!=='summary'&&scope!=='detail')return Response.json({error:'INVALID_SCOPE'},{status:400,headers:{'Cache-Control':'no-store'}});
 if(format!=='csv'&&format!=='xlsx')return Response.json({error:'INVALID_FORMAT'},{status:400,headers:{'Cache-Control':'no-store'}});
 let query;
 try{query=parseBIQuery(Object.fromEntries(url.searchParams.entries()));}
 catch{return Response.json({error:'INVALID_QUERY'},{status:400,headers:{'Cache-Control':'no-store'}});}
 try{
  const {report}=await loadBIReport(organizationId,query);
  if(scope==='detail'&&!canExportDetail(query,liveSegmentsApproved(process.env,organizationId)))
   return Response.json({error:'LIVE_DETAIL_NOT_APPROVED'},{status:403,headers:{'Cache-Control':'private, no-store'}});
  const body=format==='csv'?(scope==='summary'?csvExecutiveSummary(report):csvReport(report)):xlsxReport(report,scope);
  const headers={
   'Content-Type':format==='csv'?'text/csv; charset=utf-8':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
   'Content-Disposition':'attachment; filename="garciloga-bi-'+report.source+'-'+scope+'-'+report.bounds.from+'-'+report.bounds.to+'.'+format+'"',
   'Cache-Control':'private, no-store, max-age=0',
   'X-Content-Type-Options':'nosniff',
   'Referrer-Policy':'no-referrer',
   'Vary':'Cookie'
  };
  return new Response(format==='csv'?body:new Uint8Array(body as Buffer),{status:200,headers});
 }catch(e){
  const status=e instanceof BIRequestError?e.status:503;
  return Response.json({error:status===404?'NOT_FOUND':'REPORT_UNAVAILABLE'},{status,headers:{'Cache-Control':'no-store'}});
 }
}
