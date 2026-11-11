import 'server-only';
import type {createAdminSupabase} from './admin';
import {CRM_STAGES,type crmPipeline,type CrmDeal} from './crm';
import {CRM_SEGMENTS,type CrmTask,type CrmSegment} from './crm-workspace';
export type CrmOverview={
 pipeline:ReturnType<typeof crmPipeline>;segments:Record<CrmSegment,number>;
 cards:Pick<CrmDeal,'id'|'name'|'stage'|'expected_seats'|'expected_mxn_cents'|'next_step_at'|'updated_at'>[];
 tasks:CrmTask[];task_count:number;overdue_task_count:number;task_page:number;
};
/** Caller must check operationsStaff and reject support sessions first. No shared cache. */
export async function loadCrmOverview(admin:ReturnType<typeof createAdminSupabase>,view:string,page:string|undefined,now:Date):Promise<CrmOverview>{
 const requested=Number(page??'1');
 const {data,error}=await admin.rpc('crm_workspace_overview',{
  p_view:view,p_now:now.toISOString(),p_task_page:Number.isSafeInteger(requested)&&requested>0?requested:1
 });
 const count=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
 if(error||!data||!data.pipeline?.byStage||!Array.isArray(data.cards)||!Array.isArray(data.tasks)
  ||!count(data.task_count)||!count(data.overdue_task_count)||!count(data.task_page)||data.task_page<1
  ||!CRM_SEGMENTS.every(s=>count(data.segments?.[s]))
  ||!CRM_STAGES.every(s=>count(data.pipeline.byStage[s]?.count)&&Number.isFinite(data.pipeline.byStage[s]?.cents))
  ||!Number.isFinite(data.pipeline.weightedCents)||!Number.isFinite(data.pipeline.wonThisMonthCents)||!count(data.pipeline.overdue))throw Error('CRM_OVERVIEW_UNAVAILABLE');
 return data as CrmOverview;
}
/** Resolve only names actually referenced on this response, including archived accounts. */
export async function loadCrmReferenceNames(admin:ReturnType<typeof createAdminSupabase>,ids:(string|null|undefined)[]){
 const unique=[...new Set(ids.filter((id):id is string=>typeof id==='string'&&id.length>0))];
 if(!unique.length)return new Map<string,string>();
 const {data,error}=await admin.from('crm_accounts').select('id,name').in('id',unique);
 if(error)throw Error('CRM_REFERENCES_UNAVAILABLE');
 return new Map((data??[]).map(row=>[row.id,row.name] as [string,string]));
}
