import {workspaceUser} from '../../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {workspaceEnabled} from '../../../../../lib/workspace-sandbox';
import {buildImpactCsv,type ImpactReportMeasure,type ImpactReportStudy} from '../../../../../lib/growth-suite/impact-report';
export const dynamic='force-dynamic';
/** Only owner/admin of this active tenant can export its aggregate study. */
export async function GET(req:Request){
 if(!workspaceEnabled())return new Response(null,{status:404});
 const url=new URL(req.url),org=url.searchParams.get('organization_id')??'';
 const id=url.searchParams.get('study_id')??'';
 if(!isUuid(org)||!isUuid(id))return new Response(null,{status:400});
 const s=await workspaceUser();if(!s)return new Response(null,{status:401});
 const admin=createAdminSupabase();
 const own=await admin.from('organization_memberships').select('role,member_kind,active')
  .eq('organization_id',org).eq('user_id',s.user.id).eq('active',true).maybeSingle();
 if(own.error||!own.data||!['owner','admin'].includes(own.data.role)||own.data.member_kind!=='employee')
  return new Response(null,{status:403});
 const studyResult=await admin.from('impact_studies').select('id,organization_id,name,metric,unit,better,training_cost,value_per_unit,currency,baseline_label,after_label,method_notes')
  .eq('organization_id',org).eq('id',id).is('archived_at',null).maybeSingle();
 if(studyResult.error||!studyResult.data)return new Response(null,{status:404});
 const r=await admin.from('impact_measurements').select('cohort,period,mean,sample_size,source,recorded_at')
  .eq('study_id',id).limit(10);
 if(r.error)return new Response(null,{status:503});
 const study=studyResult.data;
 const data:ImpactReportStudy={
  id:study.id,name:study.name,metric:study.metric,unit:study.unit,
  better:study.better,training_cost:study.training_cost===null?null:Number(study.training_cost),
  value_per_unit:study.value_per_unit===null?null:Number(study.value_per_unit),
  currency:study.currency,baseline_label:study.baseline_label,
  after_label:study.after_label,method_notes:study.method_notes
 };
 const measures=((r.data??[]) as Array<{cohort:'trained'|'comparison';period:'baseline'|'after';mean:number|string;sample_size:number;source:string;recorded_at:string}>)
  .map(x=>({...x,mean:Number(x.mean)})) as ImpactReportMeasure[];
 const csv=buildImpactCsv(data,measures);
 return new Response(csv,{status:200,headers:{
  'Content-Type':'text/csv; charset=utf-8',
  'Content-Disposition':`attachment; filename="garciloga-impact-${id}.csv"`,
  'Cache-Control':'private, no-store, max-age=0',
  'X-Content-Type-Options':'nosniff'
 }});
}
