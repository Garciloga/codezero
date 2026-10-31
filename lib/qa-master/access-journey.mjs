/**
 * Real QA-only session E2E for the "Acceso" module. Auth is provided by
 * separately created Playwright storageState files; never impersonated by the
 * orchestrator and never downloaded from the app.
 * No production, no account creation, no user-data mutations.
 */
const authEmail=async page=>{
  // Read only the signed-in account's rendered email; never put it in logs.
  const x=page.locator('.profile-page p').filter({hasText:'Email:'}).locator('span[translate="no"]').first();
  return (await x.textContent({timeout:10000}).catch(()=>null))?.trim().toLowerCase()??null;
};
export const isAnonymousLanding=(status,path)=>{
  return [401,403,404].includes(status)||path==='/login';
};
export const isPrivilegedDenied=(status,path)=>{
  return [401,403,404].includes(status)||path==='/login'||path==='/inicio';
};
export const responseIsPrivate=header=>/\bno-store\b/i.test(header??'');
const check=(id,status,reason)=>({id,status,reason});
export async function runRealAccessE2E({browser,target,sessionFor,installNetworkGuard}){
  const checks=[];let learnerCtx,ownerCtx,outsiderCtx;
  const report=(id,status,reason)=>{checks.push(check(id,status,reason));};
  async function openContext(role){
    const state=sessionFor(role);
    if(!state)throw Error('ROLE_SESSION_MISSING');
    const ctx=await browser.newContext({storageState:state,serviceWorkers:'block',ignoreHTTPSErrors:false});
    await installNetworkGuard(ctx);
    return ctx;
  }
  async function openProfile(ctx){
    const page=await ctx.newPage();
    const res=await page.goto(target.origin+'/profile',{waitUntil:'domcontentloaded',timeout:20000});
    if(res?.status()!==200||new URL(page.url()).pathname!=='/profile')throw Error('PROFILE_NOT_AUTHENTICATED');
    if(!responseIsPrivate(res.headers()['cache-control']))throw Error('PRIVATE_RESPONSE_CACHEABLE');
    const email=await authEmail(page);
    if(!email||!email.includes('@'))throw Error('PROFILE_IDENTITY_UNVERIFIED');
    return {page,email};
  }
  try{
    learnerCtx=await openContext('learner');
    ownerCtx=await openContext('owner');
    outsiderCtx=await openContext('outsider');
  }catch{
    for(const ctx of [learnerCtx,ownerCtx,outsiderCtx])await ctx?.close().catch(()=>{});
    return [
      check('real-auth','BLOCKED','REAL_QA_ROLE_SESSIONS_REQUIRED'),
      check('stateful-journey','BLOCKED','REAL_QA_ROLE_SESSIONS_REQUIRED'),
    ];
  }
  try{
    let learner,owner;
    try{
      learner=await openProfile(learnerCtx);
      owner=await openProfile(ownerCtx);
      if(learner.email===owner.email)throw Error('AUTH_CONTEXTS_NOT_DISTINCT');
      report('real-auth','PASS','TWO_DISTINCT_REAL_AUTHENTICATED_PROFILES');
    }catch{
      report('real-auth','FAIL','PROFILE_AUTHENTICATION_OR_IDENTITY_FAILURE');
    }
    try{
      const a=await learnerCtx.request.get(target.origin+'/admin',{maxRedirects:0});
      const b=await outsiderCtx.request.get(target.origin+'/admin',{maxRedirects:0});
      const c=await ownerCtx.request.get(target.origin+'/admin',{maxRedirects:0});
      // App-router redirects may be 200 with an RSC redirect payload. For
      // authorization, do not treat a generic 200 as denial without a URL.
      if(!isPrivilegedDenied(a.status(),a.status()>=300&&a.status()<400?new URL(a.headers().location??'/',target).pathname:'') ||
         !isPrivilegedDenied(b.status(),b.status()>=300&&b.status()<400?new URL(b.headers().location??'/',target).pathname:'') ||
         c.status()!==200)throw Error('ROLE_POLICY_MISMATCH');
      report('access-role-boundary','PASS','ADMIN_OWNER_ALLOWED_OTHERS_DENIED');
    }catch{
      report('access-role-boundary','FAIL','ADMIN_AUTHORIZATION_FAILURE');
    }
    try{
      if(!learner)throw Error('LEARNER_NOT_AUTHENTICATED');
      const signOut=await learnerCtx.request.post(target.origin+'/api/auth/signout',
        {headers:{Origin:target.origin},maxRedirects:0,timeout:15000});
      if(signOut.status()!==303)throw Error('SIGNOUT_FAILED');
      const privateRequest=await learnerCtx.request.get(target.origin+'/profile',{maxRedirects:0});
      const loc=privateRequest.status()>=300&&privateRequest.status()<400?
        new URL(privateRequest.headers().location??'/',target).pathname:'';
      if(!isAnonymousLanding(privateRequest.status(),loc))throw Error('PRIVATE_SESSION_SURVIVED_SIGNOUT');
      // The distinct owner session must remain independently usable.
      const stillOwner=await ownerCtx.request.get(target.origin+'/admin',{maxRedirects:0});
      if(stillOwner.status()!==200)throw Error('OTHER_SESSION_LOST');
      report('stateful-journey','PASS','LOGOUT_REVOKES_ONLY_OWN_LOCAL_SESSION');
    }catch{
      report('stateful-journey','FAIL','LOGOUT_OR_SESSION_ISOLATION_FAILURE');
    }
  }finally{
    for(const ctx of [learnerCtx,ownerCtx,outsiderCtx])await ctx?.close().catch(()=>{});
  }
  return checks;
}
