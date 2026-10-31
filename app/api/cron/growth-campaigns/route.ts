import {workerAuthorized} from '../../../../lib/worker-authorization';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {dispatchDueTrainingCampaigns} from '../../../../lib/growth-suite/campaign-dispatch';
export const maxDuration=120;
export async function GET(req:Request){
 if(!growthAdvancedEnabled())return new Response(null,{status:404});
 if(!workerAuthorized(req))return new Response(null,{status:401});
 try{return Response.json(await dispatchDueTrainingCampaigns(),{headers:{'Cache-Control':'no-store'}});}
 catch{return Response.json({error:'CAMPAIGN_DISPATCH_FAILED'},{status:503});}
}
