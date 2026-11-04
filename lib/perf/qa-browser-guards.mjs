/** Fail closed: protected QA only; never aim HR write tests at production. */
export function performanceQaOrigin(raw){
  if(typeof raw!=='string'||!raw.trim())throw Error('QA_E2E_CONFIGURATION_MISSING: GARCILOGA_PERF_QA_URL');
  let url;try{url=new URL(raw)}catch{throw Error('QA_E2E_UNSAFE_TARGET')}
  const host=url.hostname.toLowerCase();
  // Only the known QA domain or dedicated performance QA alias. A unique Vercel URL can point to production.
  const allowed=host==='qa.garciloga.com'||
    /^codezero-git-feat-performance-reviews-career-[a-z0-9-]+\.vercel\.app$/.test(host);
  if(url.protocol!=='https:'||!allowed||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash)throw Error('QA_E2E_UNSAFE_TARGET');
  return url.origin;
}
export function syntheticQaEmail(raw){
  if(typeof raw!=='string'||!/^[-a-z0-9._+]+@example\.invalid$/i.test(raw.trim()))
    throw Error('QA_E2E_SYNTHETIC_EMAIL_REQUIRED');
  return raw.trim().toLowerCase();
}
export function qaUuid(raw){
  if(typeof raw!=='string'||!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(raw))
    throw Error('QA_E2E_BAD_UUID');
  return raw;
}
export function qaOnlyDisposable(value){
  if(value!=='YES')throw Error('QA_E2E_DISPOSABLE_ORG_REQUIRED');
  return true;
}
