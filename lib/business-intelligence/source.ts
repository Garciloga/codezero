import 'server-only';
import {companyContext} from '../company-server';
import {isUuid} from '../workspace-sandbox';
import {generateReport,periodBounds,simulatedRows,type BIReport,type DailyMeasure} from './engine.mjs';
import {collectBIRows} from './transport.mjs';
import {liveSegmentsApproved,canReadSegment,restrictReport,assertLiveReadModelV1,canReadBIOrganization} from './privacy.mjs';

export {parseBIQuery} from './query.mjs';
export type {BIQuery,BIMode} from './query.mjs';
import type {BIQuery} from './query.mjs';
export class BIRequestError extends Error{
 constructor(public code:string,public status:number){super(code);}
}
export async function loadBIReport(organizationId:string,query:BIQuery):Promise<{report:BIReport;organizationName:string}>{
 if(!isUuid(organizationId))throw new BIRequestError('NOT_FOUND',404);
 const context=await companyContext(organizationId);
 // Only active org owners/admins. Not platform-level roles, supervisors or generic team viewers.
 if(!context||!canReadBIOrganization(context,organizationId))throw new BIRequestError('NOT_FOUND',404);
 const segmentsApproved=liveSegmentsApproved(process.env,organizationId);
 if(!canReadSegment(query,segmentsApproved))throw new BIRequestError('LIVE_SEGMENTS_NOT_APPROVED',403);
 const bounds=periodBounds(query.from,query.to);
 let rows:DailyMeasure[];
 if(query.mode==='simulated'){
   rows=simulatedRows(organizationId,query.from,query.to);
 }else{
   // This toggle is only enabled AFTER approving the invoker-security read view
   // defined in docs/business-intelligence/read-contract.md, with RLS verified.
   if(process.env.GARCILOGA_BI_APPROVED_VIEW!=='1')throw new BIRequestError('LIVE_SOURCE_NOT_APPROVED',503);
   try{
     rows=await collectBIRows(async(offset,size)=>{
       const {data,error,count}=await context.supabase
         .from('organization_bi_daily_v1')
         .select('organization_id,day,segment,metric,value',{count:'exact'})
         .eq('organization_id',organizationId)
         .gte('day',bounds.previousFrom).lte('day',query.to)
         .order('day').order('segment').order('metric')
         .range(offset,offset+size-1);
       if(error)throw Error('BI_READ_FAILURE');
       return {rows:data,count};
     },organizationId,{requireCount:true});
     // Defense in depth: a misconfigured public view must never expose cohorts.
     assertLiveReadModelV1(rows);
   }catch(error){
     if(error instanceof Error&&error.message==='BI_ROW_LIMIT_EXCEEDED')throw new BIRequestError('DATASET_LIMIT',413);
     throw new BIRequestError('LIVE_SOURCE_UNAVAILABLE',503);
   }
 }
 let report:BIReport;
 try{report=generateReport(rows,{organizationId,from:query.from,to:query.to,segment:query.segment,source:query.mode});}
 catch(error){
  if(error instanceof Error&&error.message==='INVALID_SEGMENT_FILTER')throw new BIRequestError('UNKNOWN_SEGMENT',400);
  throw new BIRequestError('DATA_CONTRACT_VIOLATION',503);
 }
 return {report:restrictReport(report,segmentsApproved),organizationName:context.company.name};
}
