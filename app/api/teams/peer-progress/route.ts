import {NextResponse} from 'next/server';
import {createServerSupabase,getServerUser} from '../../../../lib/supabase-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
export type PeerCard={user_id:string;progress_percent:number|null;has_photo:boolean};

/** Auth + RLS + strict RPC decide visibility. No Prisma data leaves this route. */
export async function GET(req:Request){
 const {data:{user}}=await getServerUser();
 if(!user)return NextResponse.json({error:'UNAUTHENTICATED'},{status:401,headers});
 const url=new URL(req.url),org=url.searchParams.get('organization_id'),team=url.searchParams.get('team_id');
 if(!org||!team||!isUuid(org)||!isUuid(team))return NextResponse.json({error:'INVALID_REQUEST'},{status:400,headers});
 const db=await createServerSupabase();
 const {data,error}=await db.rpc('team_peer_progress',{p_org:org,p_team:team});
 if(error)return NextResponse.json({error:'NOT_AVAILABLE'},{status:503,headers});
 const cards:PeerCard[]=(data??[]).filter((item:PeerCard)=>item.user_id!==user.id)
   .map((item:PeerCard)=>({
     user_id:item.user_id,
     progress_percent:typeof item.progress_percent==='number'&&Number.isFinite(item.progress_percent)&&item.progress_percent>=0&&item.progress_percent<=100?item.progress_percent:null,
     has_photo:item.has_photo===true,
   }));
 // Deliberately never return names, attempts, nodes, skill gaps or raw assignments.
 return NextResponse.json({cards},{headers});
}
