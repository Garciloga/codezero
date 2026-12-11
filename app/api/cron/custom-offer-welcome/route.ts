import {timingSafeEqual} from 'node:crypto';
import {customWelcomeEnabled,dispatchCustomWelcome} from '../../../../lib/commercial/custom-offer-post-sale-server';
export const dynamic='force-dynamic';
export const maxDuration=60;
const headers={'Cache-Control':'private, no-store'};
export async function GET(req:Request){
 const secret=process.env.CRON_SECRET,auth=req.headers.get('authorization');
 if(!secret||secret.length<32||!auth?.startsWith('Bearer '))return new Response(null,{status:404,headers});
 const a=Buffer.from(auth.slice(7)),b=Buffer.from(secret);
 if(a.length!==b.length||!timingSafeEqual(a,b))return new Response(null,{status:404,headers});
 if(!customWelcomeEnabled())return new Response(null,{status:204,headers});
 try{return Response.json({status:await dispatchCustomWelcome()},{headers});}
 catch{return Response.json({error:'CUSTOM_WELCOME_UNAVAILABLE'},{status:503,headers});}
}
