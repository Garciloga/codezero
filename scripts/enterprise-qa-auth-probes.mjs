import { pathToFileURL } from 'node:url';

const QA_URL='https://lfbviwinvgcydgcpfezp.supabase.co';
const PUBLIC_KEY='sb_publishable_ueV-MilksWdQNvoU7SY4aQ_ncIEKyYT';
const ATTEMPT={
  p_invite:'00000000-0000-4000-8000-000000000001',
  p_actor:'00000000-0000-4000-8000-000000000001',
  p_verified_email:'qa-auth-probe@example.test',
  p_name:'QA Security Probe',
};
export function assertQaPublicEnv(env) {
  if (env.NEXT_PUBLIC_SUPABASE_URL!==QA_URL||
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!==PUBLIC_KEY)
    throw Error('QA_PUBLIC_AUTH_WRONG_PROJECT');
  if (env.VERCEL_ENV==='production')throw Error('QA_PUBLIC_AUTH_PRODUCTION_DENIED');
}
export async function probeQaAuthAnonymous(env=process.env,fetcher=fetch) {
  assertQaPublicEnv(env);
  const probes=[
    {name:'auth service available',method:'GET',path:'/auth/v1/health',expected:200},
    {name:'anonymous profiles denied',method:'GET',path:'/rest/v1/profiles?select=id&limit=1',expected:401,errorCode:'42501'},
    {name:'anonymous privileged invitation denied',method:'POST',
     path:'/rest/v1/rpc/accept_company_invitation',expected:401,errorCode:'42501',
     body:ATTEMPT},
  ];
  const result=[];
  for (const p of probes) {
    try {
      const r=await fetcher(QA_URL+p.path,{
        method:p.method,
        headers:{apikey:PUBLIC_KEY,'content-type':'application/json'},
        ...(p.body?{body:JSON.stringify(p.body)}:{}),
        signal:AbortSignal.timeout(15000),
      });
      const json=await r.json().catch(()=>({}));
      const gotCode=json?.code??json?.error_code??null;
      result.push({name:p.name,status:r.status,ok:r.status===p.expected&&
        (!p.errorCode||gotCode===p.errorCode),errorCode:gotCode});
    }catch(error){result.push({name:p.name,ok:false,error:String(error?.message||error)});}
  }
  // Inventory-only: catalog is currently 401; that is neither a public UX pass
  // nor evidence of two-tenant RLS. Keep it outside the pass denominator.
  try {
    const r=await fetcher(QA_URL+'/rest/v1/levels?select=id&limit=1',{
      headers:{apikey:PUBLIC_KEY,'content-type':'application/json'},
      signal:AbortSignal.timeout(15000),
    });
    result.push({name:'catalog anonymous access (diagnostic)',status:r.status,
      diagnostic:true,ok:null});
  }catch(error){result.push({name:'catalog anonymous access (diagnostic)',
    diagnostic:true,ok:null,error:String(error?.message||error)});}
  return result;
}
if (process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const result=await probeQaAuthAnonymous();
    for (const p of result) console.log((p.diagnostic?'OBS':p.ok?'PASS':'FAIL')+
      ' '+p.name+': '+(p.status??p.error)+' '+(p.errorCode||''));
    if(result.some(p=>!p.diagnostic&&!p.ok))process.exitCode=1;
  }catch(error){console.error('QA_PUBLIC_AUTH_BLOCKED: '+error.message);process.exitCode=1;}
}
