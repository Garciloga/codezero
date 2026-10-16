import { pathToFileURL } from 'node:url';

const QA_REF = 'lfbviwinvgcydgcpfezp';
const QA_URL = 'https://' + QA_REF + '.supabase.co';

/**
 * Server credential verification for the one approved QA project.
 * This intentionally returns structured, non-sensitive results only.
 * Never outputs, hashes, persists, or logs the credential or request headers.
 */
export function assertQaServerProbeEnvironment(env) {
  if (env.NEXT_PUBLIC_SUPABASE_URL !== QA_URL ||
      env.CODEZERO_SANDBOX_PROJECT_REF !== QA_REF ||
      env.CODEZERO_ENVIRONMENT !== 'sandbox' ||
      env.CODEZERO_WORKSPACE_SANDBOX !== '1' ||
      env.VERCEL_ENV === 'production') {
    throw Error('QA_SERVER_PROBE_WRONG_ENVIRONMENT');
  }
  if (env.NEXT_PUBLIC_APP_URL) {
    const u = new URL(env.NEXT_PUBLIC_APP_URL);
    if (u.protocol !== 'https:' ||
        u.hostname !== 'codezero-git-qa-enterprise-integrated-20261016-codezerov1.vercel.app' ||
        u.pathname !== '/' || u.search || u.hash) {
      throw Error('QA_SERVER_PROBE_WRONG_PREVIEW');
    }
  }
}

export async function verifyQaServerKey(env, request=fetch) {
  assertQaServerProbeEnvironment(env);
  const secret=env.SUPABASE_SECRET_KEY;
  if (!secret || typeof secret !== 'string' || !secret.startsWith('sb_secret_') ||
      secret !== secret.trim()) {
    return {ok:false,category:'qa_server_key_missing_or_malformed'};
  }
  const url=QA_URL + '/rest/v1/levels?select=id';
  try {
    const response=await request(url,{
      method:'HEAD',
      headers:{apikey:secret,Authorization:'Bearer '+secret,Accept:'application/json'},
      redirect:'manual',
      signal:AbortSignal.timeout(12000),
    });
    const status=response.status;
    if (status===200 || status===206) return {ok:true,http:status,category:'qa_server_key_accepted'};
    // Only allowlist response status and Supabase's public error code.
    const gateway=response.headers?.get?.('sb-error-code') || '';
    if (status===401 && gateway==='UNAUTHORIZED_INVALID_API_KEY') {
      return {ok:false,http:status,category:'qa_server_key_rejected_by_gateway'};
    }
    if (status===401 || status===403) {
      return {ok:false,http:status,category:'qa_privileged_access_denied'};
    }
    return {ok:false,http:Number(status)||0,category:'qa_data_api_unexpected_status'};
  } catch {
    return {ok:false,category:'qa_data_api_network_error'};
  }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const result=await verifyQaServerKey(process.env);
    console.log('QA_SERVER_KEY_CHECK '+JSON.stringify(result));
    if(!result.ok) process.exitCode=1;
  }catch {
    console.error('QA_SERVER_KEY_CHECK {"ok":false,"category":"qa_server_probe_environment_rejected"}');
    process.exitCode=1;
  }
}
