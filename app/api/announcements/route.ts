import {getServerUser} from '../../../lib/supabase-server';

// The old Suite API addressed a superseded announcement schema.
// Keep the route fail-closed. The supported owner API is
// /api/admin/announcements; user dismissals use /api/announcements/dismiss.
export async function POST(){
 const {data:{user}}=await getServerUser();
 if(!user)return new Response(null,{status:401,headers:{'Cache-Control':'no-store'}});
 return Response.json({code:'use_global_announcements_api'},{status:410,headers:{'Cache-Control':'no-store'}});
}
