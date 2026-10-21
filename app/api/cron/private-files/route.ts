export const maxDuration=300;
import {timingSafeEqual} from 'node:crypto';
import {backupPrivateFiles,collectAbandonedEvidence,expirePrivateFileBackups} from '../../../../lib/private-file-recovery';
import {observeOperation} from '../../../../lib/operation-observability';
async function run(req:Request){
 const secret=process.env.CRON_SECRET,given=Buffer.from(req.headers.get('authorization')??'');if(!secret||secret.length<16)return new Response(null,{status:401});const expected=Buffer.from('Bearer '+secret);if(given.length!==expected.length||!timingSafeEqual(given,expected))return new Response(null,{status:401});
 try{const backup=await backupPrivateFiles();return Response.json({backup,abandoned:await collectAbandonedEvidence(),expired:await expirePrivateFileBackups()},{status:backup.failed?503:200,headers:{'Cache-Control':'no-store'}})}catch{return Response.json({error:'PRIVATE_FILE_JOB_FAILED'},{status:503})}
}
export const GET=observeOperation('backup',run);
