// Print only policy-matching metadata. Never print or persist the OIDC token.
const e=process.env;
if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!=='Garciloga/codezero'||
 e.GITHUB_REF!=='refs/heads/feat/nara-qa-master-modular-certification-20261031'){
 console.log('NARA_QA_OIDC_IDENTITY SKIPPED');
}else{
 try{
  const url=new URL(e.ACTIONS_ID_TOKEN_REQUEST_URL);
  if(url.protocol!=='https:'||!url.hostname.endsWith('.actions.githubusercontent.com'))throw Error();
  url.searchParams.set('audience','https://github.com/Garciloga');
  const r=await fetch(url,{headers:{Authorization:'Bearer '+e.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error();
  const {value}=await r.json();
  const claims=JSON.parse(Buffer.from(value.split('.')[1],'base64url').toString('utf8'));
  const keys=['iss','aud','sub','repository','repository_id','repository_owner','repository_owner_id','ref','ref_type','workflow_ref','job_workflow_ref','event_name'];
  console.log('NARA_QA_OIDC_IDENTITY '+JSON.stringify(Object.fromEntries(keys.filter(k=>claims[k]!==undefined).map(k=>[k,claims[k]]))));
 }catch{
  console.error('NARA_QA_OIDC_IDENTITY BLOCKED · METADATA_UNAVAILABLE');process.exitCode=2;
 }
}
