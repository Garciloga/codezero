import 'server-only';
import {connect} from 'node:http2';
import {createAdminSupabase} from './admin';
import {apnsConfigured,apnsJwt,apnsPayload,classifyApns,classifyFcm,fcmConfigured,fcmMessage,googleAssertion,mobilePushEnabled,parseServiceAccount,type ProviderOutcome} from './mobile-push';
import {studyKind,studyRemindersEnabled} from './mobile-study';
type Admin=ReturnType<typeof createAdminSupabase>;
type Row={id:string;lease:string;platform:'android'|'ios';push_token:string;category:string;href:string;attempts:number};

let google:{token:string;exp:number}|null=null;
async function googleToken(fetcher:typeof fetch){
 const sa=parseServiceAccount(process.env.FCM_SERVICE_ACCOUNT_JSON);if(!sa)throw Error('FCM_NOT_CONFIGURED');
 const now=Math.floor(Date.now()/1000);
 if(google&&google.exp-60>now)return {token:google.token,project:sa.project_id};
 const res=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
  body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:googleAssertion(sa,now)}),signal:AbortSignal.timeout(10000)});
 const json=await res.json().catch(()=>null) as {access_token?:string;expires_in?:number}|null;
 if(!res.ok||!json?.access_token)throw Error('FCM_AUTH_FAILED');
 google={token:json.access_token,exp:now+(json.expires_in??3600)};
 return {token:google.token,project:sa.project_id};
}
async function sendFcm(row:Row,fetcher:typeof fetch):Promise<ProviderOutcome&{providerId:string|null}>{
 const {token,project}=await googleToken(fetcher);
 const res=await fetcher(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(project)}/messages:send`,{method:'POST',
  headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(fcmMessage(row.push_token,row.category,row.href)),signal:AbortSignal.timeout(10000)});
 const body=await res.json().catch(()=>null) as {name?:string}|null;
 return {...classifyFcm(res.status,body),providerId:typeof body?.name==='string'?body.name:null};
}

let apns:{jwt:string;iat:number}|null=null;
function apnsToken(){
 const now=Math.floor(Date.now()/1000);
 // Apple rejects tokens older than 1 h and throttles refreshes faster than every 20 min.
 if(!apns||now-apns.iat>2400)apns={jwt:apnsJwt(process.env.APNS_KEY_P8!.replace(/\\n/g,'\n'),process.env.APNS_KEY_ID!,process.env.APNS_TEAM_ID!,now),iat:now};
 return apns.jwt;
}
function sendApns(row:Row):Promise<ProviderOutcome&{providerId:string|null}>{
 const host=process.env.APNS_ENV==='sandbox'?'https://api.sandbox.push.apple.com':'https://api.push.apple.com';
 return new Promise(resolve=>{
  const done=(r:ProviderOutcome&{providerId:string|null})=>{try{client.close();}catch{}resolve(r);};
  const client=connect(host);
  client.on('error',()=>done({ok:false,retryable:true,invalidToken:false,error:'APNS_CONNECTION',providerId:null}));
  const req=client.request({':method':'POST',':path':'/3/device/'+encodeURIComponent(row.push_token),authorization:'bearer '+apnsToken(),
   'apns-topic':process.env.APNS_BUNDLE_ID!,'apns-push-type':'alert','apns-priority':'5','content-type':'application/json'});
  let status=0,id:string|null=null,data='';
  req.setTimeout(10000,()=>{req.close();done({ok:false,retryable:true,invalidToken:false,error:'APNS_TIMEOUT',providerId:null});});
  req.on('response',h=>{status=Number(h[':status']);id=typeof h['apns-id']==='string'?h['apns-id']:null;});
  req.on('data',c=>{data+=c;});
  req.on('end',()=>{let reason:string|null=null;try{reason=JSON.parse(data||'{}').reason??null;}catch{}done({...classifyApns(status,reason),providerId:id});});
  req.on('error',()=>done({ok:false,retryable:true,invalidToken:false,error:'APNS_STREAM',providerId:null}));
  req.end(JSON.stringify(apnsPayload(row.category,row.href)));
 });
}

/** One pass: claim queued pushes, send each with its provider, record the outcome. Off unless keys exist. */
export async function dispatchMobilePush(admin:Admin=createAdminSupabase(),fetcher:typeof fetch=fetch,limit=50){
 if(!mobilePushEnabled())return {skipped:'MOBILE_PUSH_DISABLED'};
 const fcm=fcmConfigured(),ios=apnsConfigured();
 if(!fcm&&!ios)return {skipped:'PUSH_PROVIDERS_NOT_CONFIGURED'};
 if(fcm&&studyRemindersEnabled()){
  const produced=await admin.rpc('mobile_study_reminders');
  if(produced.error)throw Error('STUDY_REMINDERS_UNAVAILABLE');
 }
 const claimed=await admin.rpc('mobile_push_claim',{p_limit:limit});if(claimed.error)throw Error('PUSH_OUTBOX_UNAVAILABLE');
 let sent=0,failed=0;
 for(const row of (claimed.data??[]) as Row[]){
  let r:ProviderOutcome&{providerId:string|null};
  if(row.platform==='android'&&!fcm||row.platform==='ios'&&!ios)r={ok:false,retryable:false,invalidToken:false,error:'PROVIDER_NOT_CONFIGURED',providerId:null};
  else try{
   let allowed=true;
   if(row.category==='study'){
    if(!studyRemindersEnabled()||row.platform!=='android')allowed=false;
    else{const guard=await admin.rpc('mobile_study_delivery_allowed',{p_token:row.push_token,p_kind:studyKind(row.href)});if(guard.error)throw Error('STUDY_RECHECK_FAILED');allowed=guard.data===true;}
   }
   r=allowed?(row.platform==='android'?await sendFcm(row,fetcher):await sendApns(row)):{ok:false,retryable:false,invalidToken:false,error:'STUDY_NO_LONGER_DUE',providerId:null};
  }
  catch(e){r={ok:false,retryable:true,invalidToken:false,error:e instanceof Error?e.message.slice(0,120):'SEND_FAILED',providerId:null};}
  const fin=await admin.rpc('mobile_push_finish',{p_id:row.id,p_lease:row.lease,p_ok:r.ok,p_provider_id:r.providerId,p_error:r.error,p_retryable:r.retryable,p_invalid_token:r.invalidToken});
  if(fin.error)throw Error('PUSH_OUTBOX_UNAVAILABLE');
  r.ok?sent++:failed++;
 }
 return {sent,failed};
}
