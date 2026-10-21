export const maxDuration=300;
import {workerAuthorized} from '../../../../lib/worker-authorization';
import {observeOperation} from '../../../../lib/operation-observability';
import {runFinanceDaily} from '../../../../lib/finance-daily';
/** Manual/legacy trigger. The scheduled path is the «finance.daily» job in /api/cron/ops. */
async function run(req:Request){
 if(!workerAuthorized(req))return new Response(null,{status:401});
 const r=await runFinanceDaily();return Response.json(r.out,{status:r.failed?503:200,headers:{'Cache-Control':'no-store'}});
}
export const GET=observeOperation('operations',run);
