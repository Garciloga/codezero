import {NextResponse} from 'next/server';
import {boundedForm} from '../../../../lib/bounded-form';
import {optOutHarkatMarketingRecipient} from '../../../../lib/harkat/communications-opt-out-server';

export async function POST(req:Request){
 let form:FormData;
 try{form=await boundedForm(req,1600);}catch{return new Response(null,{status:400});}
 const id=String(form.get('rid')??''),token=String(form.get('token')??'');
 const result=await optOutHarkatMarketingRecipient(id,token);
 if(result==='invalid')return new Response('Enlace inválido',{status:400});
 if(result==='unavailable')return new Response('No se pudo procesar la solicitud',{status:503});
 // No email, contact name or consent state is ever exposed in the redirect.
 return NextResponse.redirect(new URL('/comunicaciones/baja?done=1',req.url),303);
}
