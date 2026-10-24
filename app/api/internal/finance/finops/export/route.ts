import {financeSession} from '../../../../../../lib/finance-access';
import {csvCell} from '../../../../../../lib/finops';
export async function GET(){
 const s=await financeSession('finance.export');if(!s)return new Response(null,{status:403});
 const {data,error}=await s.admin.from('finops_contracts').select('legal_entity,provider,service,category,state,currency,amount_cents,cycle,next_due,fx_mxn,approval_reference').order('id').limit(10001);
 if(error)return Response.json({error:'EXPORT_UNAVAILABLE'},{status:503});if((data??[]).length>10000)return Response.json({error:'EXPORT_TOO_LARGE'},{status:413});
 const fields=['legal_entity','provider','service','category','state','currency','amount_cents','cycle','next_due','fx_mxn','approval_reference'];
 const csv='\uFEFF'+[fields.map(csvCell).join(','),...(data??[]).map(row=>fields.map(k=>csvCell((row as Record<string,unknown>)[k])).join(','))].join('\r\n');
 return new Response(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="garciloga-finops.csv"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
