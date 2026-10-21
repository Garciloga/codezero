export const maxDuration=300;
import {timingSafeEqual} from 'node:crypto';
import {applyDueDepartures,processCompanyRenewals} from '../../../../lib/company-renewals';
export async function GET(req:Request){
 const secret=process.env.CRON_SECRET,given=Buffer.from(req.headers.get('authorization')??'');if(!secret||secret.length<16)return new Response(null,{status:401});const expected=Buffer.from('Bearer '+secret);if(given.length!==expected.length||!timingSafeEqual(given,expected))return new Response(null,{status:401});
 try{return Response.json({departures:await applyDueDepartures(),renewals:await processCompanyRenewals()},{headers:{'Cache-Control':'no-store'}})}catch{return Response.json({error:'LIFECYCLE_UNAVAILABLE'},{status:503})}
}
