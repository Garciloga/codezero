import {NextResponse} from "next/server";
import {companyContext} from "../../../../lib/company-server";
import {createAdminSupabase} from "../../../../lib/admin";
import {isTrustedBrowserRequest} from "../../../../lib/security";
import {consumeRateLimit} from "../../../../lib/rate-limit";
import {isUuid} from "../../../../lib/workspace-sandbox";

export const dynamic="force-dynamic";
export const runtime="nodejs";
const allowed=new Set(["time_off","time_tracking"]);
const reply=(data:unknown,status=200)=>NextResponse.json(data,{
  status,headers:{"Cache-Control":"private, no-store"}
});

/** Only the company's own owner/admin can inspect the permission roster. */
export async function GET(req:Request){
  const org=new URL(req.url).searchParams.get("organizationId");
  if(!isUuid(org))return reply({error:"INVALID_ORGANIZATION"},400);
  const ctx=await companyContext(org);
  if(!ctx?.manager)return reply({error:"FORBIDDEN"},403);
  const db=createAdminSupabase();
  const [members,permissions,audit]=await Promise.all([
    db.from("organization_memberships")
      .select("user_id,display_name,role").eq("organization_id",org)
      .eq("active",true).order("display_name"),
    db.from("organization_member_module_permissions")
      .select("user_id,module,can_view,can_edit,updated_at")
      .eq("organization_id",org).limit(1000),
    db.from("organization_member_permission_audit")
      .select("target_user_id,actor_user_id,module,previous_view,previous_edit,new_view,new_edit,changed_at")
      .eq("organization_id",org).order("changed_at",{ascending:false}).limit(20)
  ]);
  if(members.error||permissions.error||audit.error)
    return reply({error:"PERMISSIONS_UNAVAILABLE"},503);
  return reply({
    members:(members.data??[]).filter(m=>m.role!=="owner"&&m.role!=="admin"),
    permissions:permissions.data??[],
    history:audit.data??[]
  });
}

export async function POST(req:Request){
  if(!isTrustedBrowserRequest(req))return reply({error:"INVALID_ORIGIN"},403);
  const raw=await req.text();
  if(raw.length>2048)return reply({error:"INVALID_PAYLOAD"},400);
  let body:Record<string,unknown>;
  try{body=JSON.parse(raw);}catch{return reply({error:"INVALID_JSON"},400);}
  if(!body||typeof body!=="object"||Array.isArray(body)
    ||!isUuid(body.organizationId)||!isUuid(body.userId)
    ||!allowed.has(String(body.module))
    ||typeof body.canView!=="boolean"||typeof body.canEdit!=="boolean"
    ||(body.canEdit&&!body.canView))return reply({error:"INVALID_PERMISSION"},400);
  const ctx=await companyContext(body.organizationId);
  if(!ctx?.manager)return reply({error:"FORBIDDEN"},403);
  const limit=await consumeRateLimit("member-permission:"+ctx.user.id,30,600);
  if(!limit.allowed)return reply({error:"RATE_LIMITED"},429);
  const {error}=await createAdminSupabase().rpc("set_company_module_permission",{
    p_org:body.organizationId,p_actor:ctx.user.id,p_target:body.userId,
    p_module:body.module,p_view:body.canView,p_edit:body.canEdit
  });
  if(error)return reply({error:"PERMISSION_CHANGE_DENIED"},409);
  return reply({saved:true});
}
