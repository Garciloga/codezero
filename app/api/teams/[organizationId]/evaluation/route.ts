import {evaluationReport} from '../../../../../lib/evaluation-server';
import {evaluationCsv} from '../../../../../lib/evaluation-report';
export async function GET(_:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params;
 try{
  const report=await evaluationReport(org);if(!report)return new Response(null,{status:404});
  return new Response(evaluationCsv(report.plans),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="informe-evaluacion-${new Date().toISOString().slice(0,10)}.csv"`,'Cache-Control':'private, no-store'}});
 }catch{return new Response(null,{status:503});}
}
