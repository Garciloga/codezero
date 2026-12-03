/** Only the QA execution-only role can connect. No URI, host or username from a request. */
import postgres from 'postgres';
import {qaWebhookBoundary} from './pricing-360-v21-webhook-preview.mjs';
import {persistInitialSql} from './pricing-360-v21-persistence.mjs';
const role='garciloga_v21_qa_webhook';
const loadSql='select codezero_private.pricing_v21_qa_webhook_order($1::uuid,$2::uuid) as bound_order';
function qaDbExecutor(env,connect=postgres){
 if(!qaWebhookBoundary(env))return undefined;
 const password=env.GARCILOGA_V21_QA_DB_PASSWORD,ca=env.GARCILOGA_V21_QA_DB_CA;
 if(typeof password!=='string'||password.length<24||typeof ca!=='string'||!ca.startsWith('-----BEGIN CERTIFICATE-----')||!ca.trimEnd().endsWith('-----END CERTIFICATE-----'))return undefined;
 return async(sql,params)=>{
  if(!Array.isArray(params)||!((sql===persistInitialSql&&params.length===14&&env.GARCILOGA_PRICING_V21_QA_PERSIST==='1')||(sql===loadSql&&params.length===2)))throw Error('QA_QUERY_NOT_ALLOWED');
  const client=connect({host:'db.lfbviwinvgcydgcpfezp.supabase.co',port:5432,database:'postgres',username:role,password,ssl:{ca,rejectUnauthorized:true,servername:'db.lfbviwinvgcydgcpfezp.supabase.co'},max:1,prepare:false,connect_timeout:5,query_timeout:8,idle_timeout:5,connection:{application_name:'garciloga_v21_qa_webhook',statement_timeout:5000,lock_timeout:3000}});
  try{
   return await client.begin(async tx=>{
    const identity=await tx.unsafe('select current_user as actor, session_user as login');
    if(identity.length!==1||identity[0].actor!==role||identity[0].login!==role)throw Error('QA_DB_ROLE_MISMATCH');
    return await tx.unsafe(sql,params);
   });
  }finally{await client.end({timeout:1})}
 };
}

export function qaReceiptExecutor(env,connect=postgres){
 if(env?.GARCILOGA_PRICING_V21_QA_PERSIST!=='1')return undefined;
 const execute=qaDbExecutor(env,connect);if(!execute)return undefined;
 return (sql,params)=>{if(sql!==persistInitialSql)return Promise.reject(Error('QA_QUERY_NOT_ALLOWED'));return execute(sql,params)};
}
export function qaOrderLoader(env,connect=postgres){
 const execute=qaDbExecutor(env,connect);
 return async(orderId,organizationId)=>{
  if(!execute)throw Error('QA_DB_UNAVAILABLE');
  const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
  if(!uuid(orderId)||!uuid(organizationId))return null;
  const rows=await execute(loadSql,[orderId,organizationId]);
  if(!Array.isArray(rows)||rows.length!==1)throw Error('QA_ORDER_READ_FAILED');
  const o=rows[0].bound_order;
  if(o===null)return null;
  if(!o||o.id!==orderId||o.organizationId!==organizationId||o.livemode!==false||o.grantsEntitlements!==false||o.managerVerified!==true||o.consentVerified!==true||o.legacyClear!==true||o.internalOrganization!==false)throw Error('QA_ORDER_READBACK_MISMATCH');
  return o;
 };
}
