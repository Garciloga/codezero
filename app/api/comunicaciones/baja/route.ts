import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {boundedForm} from '../../../../lib/bounded-form';
import {verifyHarkatUnsubscribe} from '../../../../lib/harkat/communications-unsubscribe.mjs';

export async function POST(req:Request){
 let form:FormData;
 try{form=await boundedForm(req,1600);}catch{return new Response(null,{status:400});}
 const id=String(form.get('rid')??''),token=String(form.get('token')??'');
 let verified=false;
 try{verified=verifyHarkatUnsubscribe(id,token);}catch{return new Response(null,{status:503});}
 if(!verified)return new Response('Enlace inválido',{status:400});
 const admin=createAdminSupabase();
 const {data:recipient,error}=await admin.from('harkat_communication_recipients')
  .select('id,email,harkat_communication_campaigns!inner(category)')
  .eq('id',id).maybeSingle();
 const associated=recipient?.harkat_communication_campaigns as unknown as {category:string}|{category:string}[]|undefined;
 const category=Array.isArray(associated)?associated[0]?.category:associated?.category;
 if(error||!recipient||!['marketing','product_update'].includes(category??''))
  return new Response('Enlace inválido',{status:400});
 const updated=await admin.from('harkat_communication_preferences').upsert({
  email:recipient.email,marketing_opt_out_at:new Date().toISOString()
 },{onConflict:'email'});
 if(updated.error)return new Response('No se pudo procesar la solicitud',{status:503});
 // Do not reveal a user's email, organization or marketing preferences.
 return NextResponse.redirect(new URL('/comunicaciones/baja?done=1',req.url),303);
}
