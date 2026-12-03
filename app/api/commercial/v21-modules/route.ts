import {commercialActor} from '../../../../lib/commercial-route-auth';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 if(process.env.VERCEL_ENV!=='production'||process.env.CODEZERO_ENVIRONMENT!=='production'||process.env.NEXT_PUBLIC_SUPABASE_URL!=='https://kwfzhpapvpdatdfwhouf.supabase.co'||process.env.GARCILOGA_PRICING_V21_LIVE_SEATS!=='1')return Response.json({error:'UNAVAILABLE'},{status:404});
 const a=await commercialActor(req,new URL(req.url).searchParams.get('organization'),false,false);if('error' in a)return a.error;
 const {data,error}=await a.supabase.rpc('pricing_v21_my_modules',{p_org:a.org});
 if(error||data?.catalogVersion!=='2026-11-26-v2.1'||!Array.isArray(data.modules))return Response.json({error:'UNAVAILABLE'},{status:503});
 return Response.json(data,{headers:{'Cache-Control':'private, no-store'}});
}