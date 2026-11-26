import postgres from 'postgres';
import {checkoutBoundary} from './pricing-360-v21-checkout-coordinator.mjs';
const role='garciloga_v21_qa_checkout';
export function qaCheckoutConfigured(env){
 const ca=env?.GARCILOGA_V21_QA_DB_CA,p=env?.GARCILOGA_V21_QA_CHECKOUT_DB_PASSWORD,o=env?.GARCILOGA_PRICING_V21_QA_ORIGIN;
 return checkoutBoundary(env)&&env.GARCILOGA_PRICING_V21_QA_UI==='1'&&typeof p==='string'&&p.length>=24&&typeof ca==='string'&&ca.startsWith('-----BEGIN CERTIFICATE-----')&&ca.trimEnd().endsWith('-----END CERTIFICATE-----')&&typeof o==='string'&&o===env.NEXT_PUBLIC_APP_URL&&/^https:\/\/(?:qa(?:-[a-z0-9-]+)?\.garciloga\.com|[a-z0-9-]+-qa[a-z0-9-]*\.vercel\.app)$/.test(o);
}
export function qaCheckoutStore(env,connect=postgres){
 if(!qaCheckoutConfigured(env))return null;
 async function call(sql,parameters){
  const host='db.lfbviwinvgcydgcpfezp.supabase.co';
  const db=connect({host,port:5432,database:'postgres',username:role,password:env.GARCILOGA_V21_QA_CHECKOUT_DB_PASSWORD,ssl:{ca:env.GARCILOGA_V21_QA_DB_CA,rejectUnauthorized:true,servername:host},max:1,prepare:false,connect_timeout:5,query_timeout:8,idle_timeout:5,connection:{application_name:role,statement_timeout:5000,lock_timeout:3000}});
  try{return await db.begin(async tx=>{const r=await tx.unsafe('select current_user as actor, session_user as login');if(r.length!==1||r[0].actor!==role||r[0].login!==role)throw Error('QA_DB_ROLE_MISMATCH');const v=await tx.unsafe(sql,parameters);if(v.length!==1)throw Error('QA_DB_RESULT_INVALID');return v[0].result})}finally{await db.end({timeout:1})}
 }
 return {reserve: x=>call('select codezero_private.pricing_v21_qa_checkout_reserve($1::uuid,$2::uuid,$3::uuid,$4::text,$5::text,$6::integer,$7::text) as result',[x.organizationId,x.actorId,x.requestKey,x.plan,x.interval,x.seats,x.consentVersion]),bindSession:x=>call('select codezero_private.pricing_v21_qa_checkout_bind($1::uuid,$2::uuid,$3::uuid,$4::text,$5::text,$6::text,$7::integer,$8::integer) as result',[x.orderId,x.organizationId,x.actorId,x.sessionId,x.customerId,x.priceId,x.seats,x.unitAmountCents])};
}
