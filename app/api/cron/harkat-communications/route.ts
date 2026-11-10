import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {processHarkatEmailBatch} from '../../../../lib/harkat/communications-delivery-server';

export const dynamic='force-dynamic';
export const maxDuration=60;
const noStore={'Cache-Control':'private, no-store'};
function authorized(header:string|null,secret:string|undefined){
 if(!secret||secret.length<32||!header?.startsWith('Bearer '))return false;
 const left=Buffer.from(header.slice(7)),right=Buffer.from(secret);
 return left.length===right.length&&timingSafeEqual(left,right);
}
/** Only a Vercel-signed cron request can trigger this route. Registering the
 * cron does NOT activate any sending: two independent sending switches
 * and provider/consent prerequisites are still mandatory.
 */
export async function GET(request:Request){
 if(!authorized(request.headers.get('authorization'),process.env.CRON_SECRET))
  return new Response(null,{status:404,headers:noStore});
 if(process.env.HARKAT_SCHEDULED_DISPATCH_ENABLED!=='1'
  ||process.env.HARKAT_BULK_SEND_ENABLED!=='1')
  return new Response(null,{status:204,headers:noStore});
 try{
  const result=await processHarkatEmailBatch();
  return NextResponse.json({ok:true,...result},{headers:noStore});
 }catch{
  return NextResponse.json({error:'HARKAT_DELIVERY_UNAVAILABLE'},{
   status:503,headers:noStore
  });
 }
}
