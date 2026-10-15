const AUTH_PARAMETERS=new Set([
  'code','token_hash','type','access_token','refresh_token','token_type',
  'expires_in','expires_at','provider_token','provider_refresh_token',
  'error','error_code','error_description',
]);
/** Retain locale/navigation parameters while removing auth material from history. */
export function recoveryLocationWithoutSecrets(pathname:string,search:string,hash:string):string {
  const query=new URLSearchParams(search),fragment=new URLSearchParams(hash.replace(/^#/,''));
  let sensitiveFragment=false;
  for (const key of AUTH_PARAMETERS) {
    query.delete(key);
    if (fragment.has(key)) { sensitiveFragment=true;fragment.delete(key); }
  }
  const remaining=query.toString();
  const anchor=sensitiveFragment ? (fragment.size ? '#'+fragment.toString() : '') : hash;
  return pathname+(remaining?'?'+remaining:'')+anchor;
}
