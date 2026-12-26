import {operationsStaff} from '../../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../../lib/support-session';
import {createAdminSupabase} from '../../../../../../../lib/admin';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())
  return Response.json({code:'TALENT_FORBIDDEN'},{status:403,headers:{'Cache-Control':'no-store'}});
 const mode=new URL(request.url).searchParams.get('mode')??'live';
 if(!['live','test'].includes(mode))return Response.json({code:'TALENT_INVALID_INPUT'},{status:400});
 const admin=createAdminSupabase();
 type Row={
  service_invoice_id:string;stripe_invoice_id:string;request_id:string;organization_id:string;
  milestone_id:string;milestone_kind:string;mode:string;currency:string;state:string;
  net_invoiced_cents:number;stripe_tax_cents:number|null;gross_invoiced_cents:number|null;
  stripe_refunded_cents:number;stripe_paid_after_refunds_cents:number;stripe_unpaid_cents:number;
  stripe_disputed_cents:number;sent_at:string|null;last_reconciled_at:string|null;
 };
 const result:Row[]=[];
 for(let offset=0;offset<5000;offset+=500){
  const query=await admin.from('talent_employer_finance_ledger')
   .select('service_invoice_id,stripe_invoice_id,request_id,organization_id,milestone_id,milestone_kind,mode,currency,state,net_invoiced_cents,stripe_tax_cents,gross_invoiced_cents,stripe_refunded_cents,stripe_paid_after_refunds_cents,stripe_unpaid_cents,stripe_disputed_cents,sent_at,last_reconciled_at')
   .eq('mode',mode).order('service_invoice_id',{ascending:true}).range(offset,offset+499);
  if(query.error)return Response.json({code:'TALENT_LEDGER_UNAVAILABLE'},{status:503});
  result.push(...(query.data??[]));
  if((query.data?.length??0)<500)break;
  if(offset===4500)return Response.json({code:'TALENT_LEDGER_TOO_LARGE_EXPORT_INCOMPLETE'},{status:409});
 }
 const headings=['service_invoice_id','stripe_invoice_id','request_id','organization_id','milestone_id','milestone_kind','mode','currency','state','net_invoiced_cents','stripe_tax_cents','gross_invoiced_cents','stripe_refunded_cents','stripe_paid_after_refunds_cents','stripe_unpaid_cents','stripe_disputed_cents','sent_at','last_reconciled_at'] as const;
 const safe=(value:unknown)=>{
  const txt=value==null?'':String(value);
  return '"'+( /^[\s]*[=+\-@]/.test(txt)?"'"+txt:txt).replaceAll('"','""')+'"';
 };
 const rows=[headings.join(','),...result.map(row=>headings.map(key=>safe(row[key])).join(','))];
 const file='garciloga-talent-stripe-'+mode+'-'+new Date().toISOString().slice(0,10)+'.csv';
 return new Response('\uFEFF'+rows.join('\r\n')+'\r\n',{headers:{
  'Content-Type':'text/csv; charset=utf-8',
  'Content-Disposition':'attachment; filename="'+file+'"',
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
 }});
}
