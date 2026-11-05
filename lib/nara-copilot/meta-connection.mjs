/**
 * Nara Copilot · Meta OAuth (Facebook pages + Instagram professionals).
 * Pure validation and URL construction only; never expose app secrets in client code.
 */
export const META_SCOPES=Object.freeze([
  'pages_show_list','pages_read_engagement','pages_manage_posts',
  'instagram_basic','instagram_content_publish','business_management',
]);
// Public Facebook Login for Business configuration ID, created by Garciloga owner.
// This is not an access token or Meta App Secret.
export const META_BUSINESS_CONFIG_ID='2686936171777314';
export const META_CALLBACK_PATH='/api/admin/marketing/copilot/meta/callback';
export const META_ACCESS_STATUS=Object.freeze({
  disabled:'NOT_CONFIGURED',
  ready:'READY_TO_AUTHORIZE',
});
const META_DOMAINS=new Set(['garciloga.com','nara-qa.garciloga.com']);
export function inspectMetaEnvironment(env={}){
  if(env.NARA_META_OAUTH_ENABLED!=='1')return Object.freeze({configured:false,reason:'DISABLED'});
  if(!/^[0-9]{8,32}$/.test(env.NARA_META_APP_ID||''))return Object.freeze({configured:false,reason:'APP_ID_MISSING'});
  if(!/^[0-9a-f]{32,64}$/i.test(env.NARA_META_APP_SECRET||''))return Object.freeze({configured:false,reason:'APP_SECRET_MISSING'});
  if(!/^v[0-9]{1,2}\.[0-9]$/.test(env.NARA_META_GRAPH_VERSION||''))return Object.freeze({configured:false,reason:'VERSION_MISSING'});
  const configId=env.NARA_META_CONFIG_ID||META_BUSINESS_CONFIG_ID;
  if(!/^[0-9]{8,32}$/.test(configId))return Object.freeze({configured:false,reason:'CONFIG_ID_INVALID'});
  let redirect;
  try{redirect=new URL(env.NARA_META_REDIRECT_URI||'');}
  catch{return Object.freeze({configured:false,reason:'REDIRECT_INVALID'});}
  if(redirect.protocol!=='https:'||!META_DOMAINS.has(redirect.hostname)||
    redirect.username||redirect.password||redirect.search||redirect.hash||
    redirect.port||redirect.pathname!==META_CALLBACK_PATH)
    return Object.freeze({configured:false,reason:'REDIRECT_INVALID'});
  // QA must never exchange real Meta grants against the production Supabase database.
  if(redirect.hostname==='nara-qa.garciloga.com'){
    let database;
    try{database=new URL(env.NEXT_PUBLIC_SUPABASE_URL||'');}
    catch{return Object.freeze({configured:false,reason:'QA_SUPABASE_NOT_CONFIGURED'});}
    if(database.protocol!=='https:'||database.hostname!=='lfbviwinvgcydgcpfezp.supabase.co'||
      database.username||database.password||database.port||database.search||database.hash||
      database.pathname!=='/')
      return Object.freeze({configured:false,reason:'QA_SUPABASE_MISMATCH'});
  }
  let key;
  try{key=Buffer.from(env.NARA_META_TOKEN_KEY||'','base64');}
  catch{return Object.freeze({configured:false,reason:'ENCRYPTION_KEY_MISSING'});}
  if(key.length!==32||env.NARA_META_TOKEN_KEY?.replace(/=+$/,'')!==key.toString('base64').replace(/=+$/,''))
    return Object.freeze({configured:false,reason:'ENCRYPTION_KEY_MISSING'});
  return Object.freeze({configured:true,reason:'CONFIGURED',appId:env.NARA_META_APP_ID,apiVersion:env.NARA_META_GRAPH_VERSION,redirectUri:redirect.toString(),configId});
}
export function metaAuthorizationUrl({appId,apiVersion,redirectUri,state,configId=META_BUSINESS_CONFIG_ID}){
  if(!/^[0-9]{8,32}$/.test(appId)||!/^v[0-9]{1,2}\.[0-9]$/.test(apiVersion)||
    !/^[A-Za-z0-9_-]{43}$/.test(state)||!/^[0-9]{8,32}$/.test(configId))
    throw Error('INVALID_OAUTH_REQUEST');
  const parsed=new URL(redirectUri);
  if(parsed.protocol!=='https:'||!META_DOMAINS.has(parsed.hostname)||parsed.pathname!==META_CALLBACK_PATH||
    parsed.username||parsed.password||parsed.port||parsed.search||parsed.hash)
    throw Error('INVALID_REDIRECT');
  const url=new URL('https://www.facebook.com/'+apiVersion+'/dialog/oauth');
  url.searchParams.set('client_id',appId);
  url.searchParams.set('redirect_uri',redirectUri);
  url.searchParams.set('state',state);
  url.searchParams.set('response_type','code');
  // Permissions are already saved in Facebook Login for Business configuration.
  // Do not mix independently requested scope params with config_id.
  url.searchParams.set('config_id',configId);
  url.searchParams.set('override_default_response_type','true');
  return url.toString();
}
export function validOAuthState(value){
 return typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
}
export function validMetaAuthorizationCode(value){
 return typeof value==='string'&&value.length>=10&&value.length<=2048&&/^[A-Za-z0-9_.-]+$/.test(value);
}
