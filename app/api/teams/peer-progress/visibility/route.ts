import {NextResponse} from 'next/server';
import {createServerSupabase,getServerUser} from '../../../../../lib/supabase-server';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return NextResponse.json({error:'FORBIDDEN'},{status:403,headers});
 const {data:{user}}=await getServerUser();
 if(!user)return NextResponse.json({error:'UNAUTHENTICATED'},{status:401,headers});
 const rate=await consumeRateLimit('team-peer-progress:'+user.id,15,60);
 if(!rate.allowed)return NextResponse.json({error:'RATE_LIMITED'},{status:429,headers});
 let data:unknown;
 try{
  const text=await req.text();if(text.length>1024)throw Error('SIZE');
  data=JSON.parse(text);
 }catch{return NextResponse.json({error:'INVALID_REQUEST'},{status:400,headers});}
 if(!data||typeof data!=='object'||Array.isArray(data))return NextResponse.json({error:'INVALID_REQUEST'},{status:400,headers});
 const input=data as Record<string,unknown>;
 const keys=Object.keys(input);
 if(keys.length!==3||!keys.every(k=>['organization_id','team_id','enabled'].includes(k))||
    typeof input.organization_id!=='string'||typeof input.team_id!=='string'||
    !isUuid(input.organization_id)||!isUuid(input.team_id)||typeof input.enabled!=='boolean')
   return NextResponse.json({error:'INVALID_REQUEST'},{status:400,headers});
 const db=await createServerSupabase();
 const result=await db.rpc('set_team_peer_progress_visibility',{
   p_org:input.organization_id,p_team:input.team_id,p_enabled:input.enabled,
 });
 if(result.error)return NextResponse.json({error:'FORBIDDEN_OR_UNAVAILABLE'},{status:403,headers});
 return NextResponse.json({enabled:result.data===true},{headers});
}
