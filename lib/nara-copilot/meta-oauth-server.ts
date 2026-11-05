import 'server-only';
import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
import {inspectMetaEnvironment,metaAuthorizationUrl} from './meta-connection.mjs';

type MetaConfig={
  appId:string;apiVersion:string;redirectUri:string;configId:string;appSecret:string;
  key:Buffer;
};
export const META_OAUTH_TTL_MS=10*60*1000;

export function requireMetaConfig(requestUrl:string):MetaConfig|null{
  const checked=inspectMetaEnvironment(process.env);
  if(!checked.configured)return null;
  // Never mix a preview host's auth code with a production redirect.
  if(new URL(requestUrl).origin!==new URL(checked.redirectUri).origin)return null;
  return {
    appId:checked.appId,apiVersion:checked.apiVersion,redirectUri:checked.redirectUri,configId:checked.configId,
    appSecret:process.env.NARA_META_APP_SECRET!,
    key:Buffer.from(process.env.NARA_META_TOKEN_KEY!,'base64'),
  };
}
export function newMetaState(){
  const value=randomBytes(32).toString('base64url');
  const hash=createHash('sha256').update(value).digest('hex');
  return {value,hash};
}
export function metaStateHash(value:string){
  return createHash('sha256').update(value).digest('hex');
}
export function prepareMetaUrl(config:MetaConfig,state:string){
  return metaAuthorizationUrl({
    appId:config.appId,apiVersion:config.apiVersion,
    redirectUri:config.redirectUri,state,configId:config.configId,
  });
}
export function sealMetaToken(token:string,actorId:string,config:MetaConfig){
  if(!token||token.length>8192)throw Error('INVALID_META_TOKEN');
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',config.key,iv);
  cipher.setAAD(Buffer.from('nara-meta:'+actorId,'utf8'));
  const encrypted=Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);
  return {
    token_ciphertext:encrypted.toString('base64'),
    token_iv:iv.toString('base64'),
    token_tag:cipher.getAuthTag().toString('base64'),
  };
}
/** Decrypt only in server code. Never return raw tokens in JSON to a browser. */
export function openMetaToken(record:{token_ciphertext:string|null;token_iv:string|null;token_tag:string|null},actorId:string,config:MetaConfig){
 if(!record.token_ciphertext||!record.token_iv||!record.token_tag)throw Error('TOKEN_UNAVAILABLE');
 const iv=Buffer.from(record.token_iv,'base64');
 const tag=Buffer.from(record.token_tag,'base64');
 const ciphertext=Buffer.from(record.token_ciphertext,'base64');
 if(iv.length!==12||tag.length!==16||ciphertext.length>8192)throw Error('TOKEN_INVALID_ENVELOPE');
 const decipher=createDecipheriv('aes-256-gcm',config.key,iv);
 decipher.setAAD(Buffer.from('nara-meta:'+actorId,'utf8'));
 decipher.setAuthTag(tag);
 const token=Buffer.concat([decipher.update(ciphertext),decipher.final()]).toString('utf8');
 if(token.length<12||token.length>8192)throw Error('TOKEN_INVALID');
 return token;
}

export async function fetchMetaUserToken(code:string,config:MetaConfig):Promise<{access_token:string;expires_at:string|null}>{
  const url=new URL('https://graph.facebook.com/'+config.apiVersion+'/oauth/access_token');
  url.searchParams.set('client_id',config.appId);
  url.searchParams.set('client_secret',config.appSecret);
  url.searchParams.set('redirect_uri',config.redirectUri);
  url.searchParams.set('code',code);
  // The Graph OAuth exchange documents query params. Never log URL or response.
  const response=await fetch(url,{
    method:'GET',redirect:'error',cache:'no-store',
    headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000),
  });
  if(!response.ok)throw Error('META_EXCHANGE_FAILED');
  const raw=await response.text();
  if(raw.length>16000)throw Error('META_EXCHANGE_RESPONSE_TOO_LONG');
  let data:unknown;
  try{data=JSON.parse(raw);}catch{throw Error('META_EXCHANGE_INVALID_JSON');}
  if(!data||typeof data!=='object'||!('access_token'in data)||
     typeof data.access_token!=='string'||data.access_token.length<12||
     data.access_token.length>8192)throw Error('META_EXCHANGE_INVALID_TOKEN');
  let expiresAt:null|string=null;
  if('expires_in'in data&&typeof data.expires_in==='number'&&
     Number.isFinite(data.expires_in)&&data.expires_in>0&&data.expires_in<=60*60*24*365)
    expiresAt=new Date(Date.now()+Math.floor(data.expires_in)*1000).toISOString();
  return {access_token:data.access_token,expires_at:expiresAt};
}
