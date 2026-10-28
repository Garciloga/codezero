import {parseOrbitAnalyticsQuery,personalAnalyticsCsv} from './orbit-analytics-view.ts';
type Filters=ReturnType<typeof parseOrbitAnalyticsQuery>;
type PersonalReport=Parameters<typeof personalAnalyticsCsv>[0];
export class OrbitReportError extends Error{
 status:401|403|503;
 constructor(status:401|403|503){super('PERSONAL_REPORT_UNAVAILABLE');this.status=status;}
}
/** No user/org identities are accepted here. The reader must derive the actor from its live session. */
export async function personalReportResponse(url:URL,read:(filters:Filters)=>Promise<PersonalReport>){
 const headers={'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff'};
 let filters:Filters;
 try{
  const query:Record<string,string|string[]>={};
  for(const [key,value] of url.searchParams){if(Object.hasOwn(query,key))throw Error('DUPLICATE_FILTER');query[key]=value;}
  filters=parseOrbitAnalyticsQuery(query);if(filters.company)throw Error('PERSONAL_SCOPE_ONLY');
 }catch{return Response.json({error:'Filtros no válidos para el informe personal.'},{status:400,headers});}
 try{
  const report=await read(filters);
  return new Response(personalAnalyticsCsv(report),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="garciloga-informe-personal.csv"'}});
 }catch(error){const status=error instanceof OrbitReportError?error.status:503;
  return Response.json({error:'El informe personal no está disponible.'},{status,headers});
 }
}
