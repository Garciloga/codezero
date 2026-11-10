import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {processHarkatEmailBatch} from '../../../../lib/harkat/communications-delivery-server';

export const dynamic='force-dynamic';
export const maxDuration=60;
const authorized=(authorization:string|null,secret:string|undefined)=>{
 if(!secret||secret.length<32||!authorization?.startsWith('Bearer '))return false;
 const provided=Buffer.from(authorization.slice(7));
 const expected=Buffer.from(secret);
 return provided.length===expected.length&&timingSafeEqual(provided,expected);
};
/** Private worker endpoint. Not a Vercel cron by default and not accessible
 * with a normal user session or from the Harkat browser interface.
 */
export async function POST(req:Request){
 if(!authorized(req.headers.get('authorization'),process.env.HARKAT_DELIVERY_CRON_SECRET))
  return new Response(null,{status:404});
 if(process.env.HARKAT_BULK_SEND_ENABLED!=='1')
  return new Response('Delivery disabled',{status:503});
 try{
  const result=await processHarkatEmailBatch();
  return NextResponse.json(result,{headers:{'Cache-Control':'private, no-store'}});
 }catch{
  return NextResponse.json({error:'DELIVERY_UNAVAILABLE'},{status:503,
   headers:{'Cache-Control':'private, no-store'}});
 }
}
