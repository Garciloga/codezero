import {createAdminSupabase} from '../../../../lib/admin';
import {handleBIRefreshRequest} from '../../../../lib/business-intelligence/refresh-job.mjs';

export const dynamic='force-dynamic';
export const runtime='nodejs';

// Scheduled by vercel.json (daily, UTC). Vercel sends Authorization: Bearer $CRON_SECRET.
export async function GET(request:Request){
 return handleBIRefreshRequest(request,{
  secret:process.env.CRON_SECRET,
  rpc:(name,args)=>createAdminSupabase().rpc(name,args)
 });
}
