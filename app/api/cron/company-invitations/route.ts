export const maxDuration=300;
import {workerAuthorized} from '../../../../lib/worker-authorization';
import {processCompanyImportQueue} from '../../../../lib/company-import-queue';
export async function GET(req:Request){
 if(!workerAuthorized(req))return new Response(null,{status:401});
 try{return Response.json(await processCompanyImportQueue(10),{headers:{'Cache-Control':'no-store'}})}catch{return Response.json({error:'QUEUE_UNAVAILABLE'},{status:503})}
}
