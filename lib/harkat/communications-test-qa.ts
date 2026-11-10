/** Fail-closed QA guard for the Harkat corporate-email self-test.
 * Preview must never send a test that writes to the production database.
 * This guard does not expose or try to decode Supabase credentials.
 */
export const HARKAT_SELF_TEST_QA_PROJECT_REF='lfbviwinvgcydgcpfezp';
export function harkatSelfTestQaEnvironment(
 env:Record<string,string|undefined>=process.env
):boolean{
 if(env.VERCEL_ENV!=='preview'
  ||env.HARKAT_TEST_EXPECTED_SUPABASE_PROJECT_REF!==HARKAT_SELF_TEST_QA_PROJECT_REF)
  return false;
 try{
  const url=new URL(env.NEXT_PUBLIC_SUPABASE_URL??'');
  return url.protocol==='https:'&&url.host===HARKAT_SELF_TEST_QA_PROJECT_REF+'.supabase.co'
    &&url.pathname==='/'&&url.username===''&&url.password==='';
 }catch{return false;}
}
