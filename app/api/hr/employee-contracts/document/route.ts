import {NextResponse} from "next/server";
import {createAdminSupabase} from "../../../../../lib/admin";
import {companyContext} from "../../../../../lib/company-server";
import {isUuid} from "../../../../../lib/workspace-sandbox";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(req:Request){
  const q=new URL(req.url).searchParams;
  const organizationId=q.get("organizationId"),documentId=q.get("documentId");
  if(!isUuid(organizationId)||!isUuid(documentId))return Response.json({error:"NOT_FOUND"},{status:404});
  const session=await companyContext(organizationId);
  if(!session)return Response.json({error:"NOT_FOUND"},{status:404});
  const admin=createAdminSupabase();
  const {data:doc}=await admin.from("hr_employee_contract_documents")
    .select("object_path,filename,contract_id").eq("organization_id",organizationId)
    .eq("id",documentId).maybeSingle();
  if(!doc)return Response.json({error:"NOT_FOUND"},{status:404});
  const {data:contract}=await admin.from("hr_employee_contracts").select("user_id")
    .eq("organization_id",organizationId).eq("id",doc.contract_id).maybeSingle();
  // El administrador de la empresa y el propio empleado son los únicos lectores.
  if(!contract||(contract.user_id!==session.user.id&&!session.manager))
    return Response.json({error:"NOT_FOUND"},{status:404});
  const {data,error}=await admin.storage.from("hr-employee-contracts")
    .createSignedUrl(doc.object_path,60,{download:doc.filename});
  if(error||!data?.signedUrl)return Response.json({error:"DOCUMENT_UNAVAILABLE"},{status:503});
  const r=NextResponse.redirect(data.signedUrl,302);
  r.headers.set("Cache-Control","private, no-store");
  r.headers.set("Referrer-Policy","no-referrer");
  return r;
}
