import {boundedJson} from '../../../../lib/bounded-json';
import {providerContextAllowed,providerOperation,verifyProviderRequest} from '../../../../lib/qa-master/provider-integrations';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=180;
const headers={'Cache-Control':'private, no-store'};
export async function POST(req:Request){
 if(!providerContextAllowed())return new Response(null,{status:404,headers});
 let body:unknown;try{body=await boundedJson(req,12000);}catch{return new Response(null,{status:400,headers});}
 if(req.headers.get('origin')!==new URL(req.url).origin||!verifyProviderRequest(body,req.headers.get('x-nara-qa-timestamp')??'',req.headers.get('x-nara-qa-signature')??''))return new Response(null,{status:403,headers});
 try{return Response.json(await providerOperation(body,req),{headers});}
 catch(error){const message=error instanceof Error?error.message:'';return Response.json({ok:false,code:/^[A-Z_0-9]+$/.test(message)?message:'QA_PROVIDER_OPERATION_FAILED'},{status:422,headers});}
}
