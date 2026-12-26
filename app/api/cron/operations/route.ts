import {observeOperation} from "../../../../lib/operation-observability";
import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {operationsEnabled} from '../../../../lib/operations-feature';
import {runOperationsJob} from '../../../../lib/operations-server';
/** Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. Without the secret the job never runs. */
function authorized(req:Request){
 const secret=process.env.CRON_SECRET;if(!secret||secret.length<16)return false;
 const given=Buffer.from(req.headers.get('authorization')??''),expected=Buffer.from('Bearer '+secret);
 return given.length===expected.length&&timingSafeEqual(given,expected);
}
async function handleGET(req:Request){
 if(!operationsEnabled())return new Response(null,{status:404});
 if(!authorized(req))return new Response(null,{status:401});
 try{return NextResponse.json(await runOperationsJob(),{headers:{'Cache-Control':'no-store'}});}
 catch{return NextResponse.json({error:'OPERATIONS_JOB_FAILED'},{status:500});}
}

export const GET=observeOperation("operations",handleGET,false);
