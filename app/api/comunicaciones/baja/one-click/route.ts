import {optOutHarkatMarketingRecipient} from '../../../../../lib/harkat/communications-opt-out-server';

/** RFC 8058 one-click unsubscribe: mail clients POST to a signed, opaque URL.
 * GET is deliberately unsupported so previews, antivirus crawlers and link
 * scanners cannot mutate subscription preferences.
 */
export async function POST(req:Request){
 const url=new URL(req.url);
 const recipientId=url.searchParams.get('rid')??'';
 const token=url.searchParams.get('token')??'';
 const status=await optOutHarkatMarketingRecipient(recipientId,token);
 const headers={'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'};
 if(status==='unavailable')return new Response('No disponible',{status:503,headers});
 if(status==='invalid')return new Response('Enlace inválido',{status:400,headers});
 return new Response('Suscripción cancelada',{status:200,headers});
}
