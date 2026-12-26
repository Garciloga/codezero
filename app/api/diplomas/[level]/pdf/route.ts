import {createServerSupabase} from '../../../../../lib/supabase-server';
import {reportPdf} from '../../../../../lib/report-pdf';
import {downloadHeaders} from '../../../../../lib/download';
import {localeContext,serverTranslator} from '../../../../../lib/localization/server';
import {LANGUAGE_TAGS} from '../../../../../lib/localization/shared';

/** Lote 7.3 · PDF of a diploma already saved in the account, for phones where printing is not available. Own rows only (RLS). */
export async function GET(_req:Request,{params}:{params:Promise<{level:string}>}){
 const {level}=await params;
 if(!/^([1-9]|1[0-5])$/.test(level))return new Response(null,{status:404});
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();if(!user)return new Response(null,{status:401});
 const {data,error}=await supabase.from('issued_block_diplomas').select('id,learner_name,block_title,issued_at,level_number').eq('user_id',user.id).eq('level_number',Number(level)).maybeSingle();
 if(error)return new Response(null,{status:503});if(!data)return new Response(null,{status:404});
 const [t,{locale}]=await Promise.all([serverTranslator(),localeContext()]);
 const date=new Date(data.issued_at).toLocaleDateString(LANGUAGE_TAGS[locale],{timeZone:'America/Mexico_City',dateStyle:'long'});
 const pdf=reportPdf(['Garciloga',t('Diploma de bloque'),'',data.learner_name,`${t('Bloque')} ${data.level_number} · ${t(data.block_title)}`,`${t('Fecha de emisión')}: ${date}`,'',`${t('Identificador')}: ${data.id}`,t('Constancia educativa emitida por la plataforma; no es un título oficial.')]);
 return new Response(new Uint8Array(pdf),{headers:downloadHeaders(`garciloga-diploma-bloque-${data.level_number}.pdf`,'application/pdf')});
}
