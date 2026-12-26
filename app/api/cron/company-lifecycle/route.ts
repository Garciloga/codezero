export const maxDuration=300;
import {workerAuthorized} from '../../../../lib/worker-authorization';
import {applyDueDepartures,processCompanyRenewals} from '../../../../lib/company-renewals';
export async function GET(req:Request){
 if(!workerAuthorized(req))return new Response(null,{status:401});
 try{return Response.json({departures:await applyDueDepartures(),renewals:await processCompanyRenewals()},{headers:{'Cache-Control':'no-store'}})}catch{return Response.json({error:'LIFECYCLE_UNAVAILABLE'},{status:503})}
}
