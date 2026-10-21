export const maxDuration=300;
import {timingSafeEqual} from 'node:crypto';
import {processCompanyImportQueue} from '../../../../lib/company-import-queue';
export async function GET(req:Request){
 const secret=process.env.CRON_SECRET,actual=Buffer.from(req.headers.get('authorization')??'');if(!secret||secret.length<16)return new Response(null,{status:401});
 const expected=Buffer.from('Bearer '+secret);if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return new Response(null,{status:401});
 try{return Response.json(await processCompanyImportQueue(10),{headers:{'Cache-Control':'no-store'}})}catch{return Response.json({error:'QUEUE_UNAVAILABLE'},{status:503})}
}
