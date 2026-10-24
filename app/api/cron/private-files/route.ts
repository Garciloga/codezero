export const maxDuration=300;
import {workerAuthorized} from '../../../../lib/worker-authorization';
import {backupPrivateFiles,collectAbandonedEvidence,expirePrivateFileBackups} from '../../../../lib/private-file-recovery';
import {observeOperation} from '../../../../lib/operation-observability';
async function run(req:Request){
 if(!workerAuthorized(req))return new Response(null,{status:401});
 try{const backup=await backupPrivateFiles();return Response.json({backup,abandoned:await collectAbandonedEvidence(),expired:await expirePrivateFileBackups()},{status:backup.failed?503:200,headers:{'Cache-Control':'no-store'}})}catch(error){if(error instanceof Error&&error.message==='RECOVERY_BUSY')return Response.json({busy:true},{status:202});return Response.json({error:'PRIVATE_FILE_JOB_FAILED'},{status:503})}
}
export const GET=observeOperation('backup',run);
