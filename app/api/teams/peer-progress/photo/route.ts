import {getServerUser,createServerSupabase} from '../../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {PHOTO_BUCKET} from '../../../../../lib/profile-photo';
import {isUuid} from '../../../../../lib/workspace-sandbox';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
/** A private photo proxy: only a peer currently exposed by the DB function. */
export async function GET(req:Request){
 const {data:{user}}=await getServerUser();
 if(!user)return new Response(null,{status:401,headers});
 const q=new URL(req.url).searchParams;
 const org=q.get('organization_id'),team=q.get('team_id'),peer=q.get('user_id');
 if(!org||!team||!peer||!isUuid(org)||!isUuid(team)||!isUuid(peer))
   return new Response(null,{status:404,headers});
 const db=await createServerSupabase();
 const {data,error}=await db.rpc('team_peer_progress',{p_org:org,p_team:team});
 if(error||!(data??[]).some((p:{user_id:string;has_photo:boolean})=>p.user_id===peer&&p.has_photo===true&&p.user_id!==user.id))
   return new Response(null,{status:404,headers});
 const {data:file,error:storageError}=await createAdminSupabase().storage
   .from(PHOTO_BUCKET).download(peer+'/avatar.webp');
 if(storageError||!file)return new Response(null,{status:404,headers});
 const bytes=await file.arrayBuffer();
 const current=await db.rpc('team_peer_progress',{p_org:org,p_team:team});
 if(current.error||!(current.data??[]).some((p:{user_id:string;has_photo:boolean})=>p.user_id===peer&&p.has_photo===true&&p.user_id!==user.id))return new Response(null,{status:404,headers});
 return new Response(bytes,{headers:{...headers,'Content-Type':'image/webp'}});
}
