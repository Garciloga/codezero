// Local Next server in one process, avoiding dev CLI worker restart loops in managed runners.
process.env.NODE_ENV='production';
process.env.NEXT_TELEMETRY_DISABLED='1';
const {startServer}=await import('next/dist/server/lib/start-server.js');
const target=new URL(process.env.TALENT_QA_BASE_URL??'http://127.0.0.1:3377');
if(target.protocol!=='http:'||!['127.0.0.1','localhost'].includes(target.hostname))throw Error('Local target required');
await startServer({dir:process.cwd(),port:Number(target.port||80),isDev:false,hostname:target.hostname,allowRetry:false});
