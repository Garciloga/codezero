import {observeOperation} from '../../../../../lib/operation-observability';
import {createAdminSupabase} from '../../../../../lib/admin';
import {workspaceUser} from '../../../../../lib/workspace-server';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {noStore} from '../../../../../lib/mobile-api';
import {MOBILE_EVIDENCE_BUCKET,mobileEvidenceEnabled} from '../../../../../lib/mobile-evidence';
export const runtime='nodejs';
type Context={params:Promise<{id:string}>};
/** Descarga privada: la persona o quien puede gestionarla en la organización de la entrega. */
async function handleGET(_req:Request,{params}:Context){
 if(!mobileEvidenceEnabled())return new Response(null,{status:404,headers:noStore});
 const {id}=await params;if(!isUuid(id))return new Response(null,{status:404,headers:noStore});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401,headers:noStore});
 const admin=createAdminSupabase();
 const allowed=await admin.rpc('can_view_mobile_evidence',{p_actor:session.user.id,p_evidence:id});
 if(allowed.error||allowed.data!==true)return new Response(null,{status:404,headers:noStore});
 const row=await admin.from('learning_mobile_evidence').select('storage_path,mime,kind').eq('id',id).maybeSingle();
 if(row.error||!row.data)return new Response(null,{status:404,headers:noStore});
 const file=await admin.storage.from(MOBILE_EVIDENCE_BUCKET).download(row.data.storage_path);
 if(file.error||!file.data)return new Response(null,{status:404,headers:noStore});
 const ext=row.data.storage_path.split('.').pop();
 return new Response(await file.data.arrayBuffer(),{headers:{...noStore,'Content-Type':row.data.mime,
  'Content-Disposition':`inline; filename="evidencia-${row.data.kind}.${ext}"`,'Content-Security-Policy':"default-src 'none'; media-src 'self'; img-src 'self'; sandbox"}});
}
export const GET=observeOperation('storage',handleGET,true);
