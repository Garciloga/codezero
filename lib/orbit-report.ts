import {parseOrbitAnalyticsQuery,personalAnalyticsCsv,personalAnalyticsRows} from './orbit-analytics-view.ts';
import {xlsxTable} from './business-intelligence/export.mjs';
type Filters=ReturnType<typeof parseOrbitAnalyticsQuery>;
type PersonalReport=Parameters<typeof personalAnalyticsCsv>[0];
export class OrbitReportError extends Error{
 status:401|403|503;
 constructor(status:401|403|503){super('PERSONAL_REPORT_UNAVAILABLE');this.status=status;}
}
/** The same session-derived, self-only reader feeds CSV and real XLSX.
 * A caller may choose only format and personal filters, never user/tenant IDs. */
export async function personalReportResponse(url:URL,read:(filters:Filters)=>Promise<PersonalReport>,t:(key:string)=>string=(key)=>key){
 const headers={'Cache-Control':'private, no-store, max-age=0','Vary':'Cookie','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff'};
 let filters:Filters,format:'csv'|'xlsx';
 try{
  const query:Record<string,string|string[]>={};
  for(const [key,value] of url.searchParams){if(Object.hasOwn(query,key))throw Error('DUPLICATE_FILTER');query[key]=value;}
  const requested=query.format??'csv';
  if(requested!=='csv'&&requested!=='xlsx')throw Error('INVALID_REPORT_FORMAT');
  format=requested;
  delete query.format;
  filters=parseOrbitAnalyticsQuery(query);if(filters.company)throw Error('PERSONAL_SCOPE_ONLY');
 }catch{return Response.json({error:t('Filtros no válidos para el informe personal.')},{status:400,headers});}
 try{
  const report=await read(filters);
  // The reader is session-bound, but a missing self row or degraded source
  // must never be packaged as a successful downloadable report.
  if(!report?.row||!report.progressAvailable||!report.evidenceAvailable)throw new OrbitReportError(503);
  if(format==='xlsx'){
   const rows=personalAnalyticsRows(report,t);
   // Keep the same columns/data whitelist as CSV. A literal inlineStr never
   // becomes a formula even if a competency title begins with =,+,- or @.
   const body=xlsxTable(rows,{sheetName:t('Informe personal'),widths:[50,72,30,32]});
   return new Response(new Uint8Array(body),{headers:{...headers,
    'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition':'attachment; filename="garciloga-informe-personal.xlsx"'}});
  }
  return new Response(personalAnalyticsCsv(report,t),{headers:{...headers,
   'Content-Type':'text/csv; charset=utf-8',
   'Content-Disposition':'attachment; filename="garciloga-informe-personal.csv"'}});
 }catch(error){const status=error instanceof OrbitReportError?error.status:503;
  return Response.json({error:t('El informe personal no está disponible.')},{status,headers});
 }
}
