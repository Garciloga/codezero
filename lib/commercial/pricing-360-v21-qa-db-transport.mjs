/** Only the QA execution-only role can connect. No URI, host or username from a request. */
import postgres from 'postgres';
import {qaWebhookBoundary} from './pricing-360-v21-webhook-preview.mjs';
import {persistInitialSql} from './pricing-360-v21-persistence.mjs';
const role='garciloga_v21_qa_webhook';
export function qaReceiptExecutor(env,connect=postgres){
 if(!qaWebhookBoundary(env)||env.GARCILOGA_PRICING_V21_QA_PERSIST!=='1')return undefined;
 const password=env.GARCILOGA_V21_QA_DB_PASSWORD,ca=env.GARCILOGA_V21_QA_DB_CA;
 if(typeof password!=='string'||password.length<24||typeof ca!=='string'||!ca.startsWith('-----BEGIN CERTIFICATE-----')||!ca.trimEnd().endsWith('-----END CERTIFICATE-----'))return undefined;
 return async(sql,params)=>{
  if(sql!==persistInitialSql||!Array.isArray(params)||params.length!==14)throw Error('QA_QUERY_NOT_ALLOWED');
  const client=connect({host:'db.lfbviwinvgcydgcpfezp.supabase.co',port:5432,database:'postgres',username:role,password,ssl:{ca,rejectUnauthorized:true,servername:'db.lfbviwinvgcydgcpfezp.supabase.co'},max:1,prepare:false,connect_timeout:5,query_timeout:8,idle_timeout:5,connection:{application_name:'garciloga_v21_qa_webhook',statement_timeout:5000,lock_timeout:3000}});
  try{
   return await client.begin(async tx=>{
    const identity=await tx.unsafe('select current_user as actor, session_user as login');
    if(identity.length!==1||identity[0].actor!==role||identity[0].login!==role)throw Error('QA_DB_ROLE_MISMATCH');
    return await tx.unsafe(persistInitialSql,params);
   });
  }finally{await client.end({timeout:1})}
 };
}
