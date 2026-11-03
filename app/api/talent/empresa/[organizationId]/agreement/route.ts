import {employerAccess} from '../../../../../../lib/talent/employer-requests';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{organizationId:string}>};
const fail=(code:string,status=400)=>Response.json({code},{status,headers:{'Cache-Control':'no-store'}});
export async function GET(request:Request,{params}:Context){
 const {organizationId}=await params;
 const ctx=await employerAccess(organizationId);
 if(!ctx)return fail('TALENT_FORBIDDEN',403);
 const query=new URL(request.url).searchParams;
 const requestId=query.get('requestId'),agreementId=query.get('agreementId');
 if(!isUuid(requestId)||!isUuid(agreementId))return fail('TALENT_INVALID_INPUT');
 const [req,agreement,org]=await Promise.all([
  ctx.admin.from('talent_employer_requests').select('id,position_title,organization_id')
   .eq('id',requestId).eq('organization_id',organizationId).maybeSingle(),
  ctx.admin.from('talent_employer_service_agreements')
   .select('id,request_id,version,position_title,fee_cents,currency,fee_model,terms,terms_sha,status,proposed_at,resolved_by,resolved_at')
   .eq('id',agreementId).eq('request_id',requestId).eq('status','accepted').maybeSingle(),
  ctx.admin.from('organizations').select('name').eq('id',organizationId).maybeSingle()
 ]);
 if(req.error||agreement.error||org.error)return fail('TALENT_UNAVAILABLE',503);
 if(!req.data||!agreement.data||!org.data)return fail('TALENT_NOT_FOUND',404);
 const row=agreement.data;
 const money=new Intl.NumberFormat('es-MX',{style:'currency',currency:row.currency}).format(Number(row.fee_cents)/100);
 const text=[
  'GARCILOGA TALENT — CONSTANCIA DE ACEPTACIÓN DE CONDICIONES DE SERVICIO',
  'Versión '+row.version,
  'Empresa: '+org.data.name,
  'Encargo: '+row.position_title,
  'ID del encargo: '+requestId,
  'Honorarios pactados antes de impuestos: '+money,
  'Modelo de honorarios: '+row.fee_model,
  'Propuesta registrada: '+row.proposed_at,
  'Aceptación registrada: '+row.resolved_at,
  'ID del representante autenticado que aceptó: '+row.resolved_by,
  'Huella SHA-256 de los términos y cotización: '+row.terms_sha,
  '',
  'CONDICIONES EXACTAS ACEPTADAS',
  row.terms,
  '',
  'Esta constancia conserva la versión aceptada y la referencia de auditoría.',
  'No representa firma electrónica certificada, CFDI, depósito bancario ni contrato laboral.',
  'Requiere revisión jurídica y fiscal para su uso contractual definitivo.'
 ].join('\n');
 const filename='garciloga-talent-acuerdo-'+requestId.slice(0,8)+'-v'+row.version+'.txt';
 return new Response(text,{headers:{
  'Content-Type':'text/plain; charset=utf-8',
  'Content-Disposition':'attachment; filename="'+filename+'"',
  'Cache-Control':'private, no-store',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer'
 }});
}
