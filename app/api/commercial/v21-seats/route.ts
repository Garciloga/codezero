import {commercialActor,isUuid} from '../../../../lib/commercial-route-auth';
export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const configured=()=>process.env.VERCEL_ENV==='production'&&process.env.CODEZERO_ENVIRONMENT==='production'&&process.env.NEXT_PUBLIC_SUPABASE_URL==='https://kwfzhpapvpdatdfwhouf.supabase.co'&&process.env.GARCILOGA_PRICING_V21_LIVE_SEATS==='1';
export async function GET(req:Request){
 if(!configured())return reply({error:'UNAVAILABLE'},404);
 const a=await commercialActor(req,new URL(req.url).searchParams.get('organization'),true,false);if('error' in a)return a.error;
 const {data,error}=await a.supabase.rpc('pricing_v21_seat_status',{p_org:a.org});
 return error?reply({error:'UNAVAILABLE'},503):reply(data);
}
export async function POST(req:Request){
 if(!configured())return reply({error:'UNAVAILABLE'},404);
 let b;try{const raw=await req.text();if(raw.length>2048)return reply({error:'INVALID_REQUEST'},413);b=JSON.parse(raw)}catch{return reply({error:'INVALID_REQUEST'},400)}
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='assign,organization,userId'||!isUuid(b.organization)||!isUuid(b.userId)||typeof b.assign!=='boolean')return reply({error:'INVALID_REQUEST'},400);
 const a=await commercialActor(req,b.organization,true,true);if('error' in a)return a.error;
 const {data,error}=await a.supabase.rpc('pricing_v21_manage_seat',{p_org:a.org,p_target:b.userId,p_assign:b.assign});
 if(error)return reply({error:error.code==='42501'?'FORBIDDEN':'LICENSE_OR_SEAT_UNAVAILABLE'},error.code==='42501'?403:409);
 if(!['assigned','already_assigned','released'].includes(data))return reply({error:'UNAVAILABLE'},503);
 return reply({status:data});
}