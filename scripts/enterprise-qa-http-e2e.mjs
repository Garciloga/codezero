import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const QA_ALIAS = 'codezero-git-qa-enterprise-integrated-20261016-codezerov1.vercel.app';
export function assertQaPreviewUrl(input) {
  const url = new URL(input || '');
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      url.hostname !== QA_ALIAS || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('QA_PREVIEW_URL_REQUIRED');
  }
  return url.origin;
}

/** A safe, explicit HTTP smoke runner. It never guesses a production target. */
export async function probeEnterpriseQa(base, fetchImpl = fetch, bypassSecret = '') {
  const origin = assertQaPreviewUrl(base);
  const results = [];
  const request = async (path, options = {}) => {
    const headers = {
      'User-Agent': 'Garciloga-Enterprise-QA-HTTP/1',
      ...(bypassSecret ? {'x-vercel-protection-bypass': bypassSecret} : {}),
      ...(options.headers || {}),
    };
    const res = await fetchImpl(origin + path, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      ...options, headers,
    });
    if ([401, 403].includes(res.status) && res.headers.get('x-vercel-id') &&
        (res.headers.get('content-type') || '').includes('text/html') &&
        path === '/') {
      throw new Error('QA_PREVIEW_PROTECTION_BYPASS_REQUIRED');
    }
    return res;
  };
  const check = async (label, fn) => {
    try { await fn(); results.push({case:label,ok:true}); }
    catch (e) { results.push({case:label,ok:false,reason:e?.message || String(e)}); }
  };
  for (const path of ['/', '/login', '/pricing', '/terms', '/privacy', '/robots.txt']) {
    await check('GET ' + path, async () => {
      const res = await request(path);
      assert.equal(res.status,200, 'status ' + res.status);
    });
  }
  await check('GET /api/health QA database', async () => {
    const res = await request('/api/health');
    assert.equal(res.status,200,'status '+res.status);
    const data = await res.json();
    assert.equal(data.ok,true);
    assert.equal(data.database,true);
  });
  for (const path of ['/dashboard','/profile','/teams']) {
    await check('guest redirect ' + path, async () => {
      const res = await request(path);
      assert.ok([302,303,307,308].includes(res.status), 'status '+res.status);
      const loc = new URL(res.headers.get('location'), origin);
      assert.equal(loc.origin,origin);
      assert.equal(loc.pathname,'/login');
    });
  }
  await check('guest export denied',async () => {
    const res = await request('/api/profile/export');
    assert.equal(res.status,401);
  });
  await check('foreign origin invitation denied',async () => {
    const res=await request('/api/teams/accept',{method:'POST',
      headers:{origin:'https://attacker.invalid','content-type':'application/x-www-form-urlencoded'},
      body:'invitation_id=00000000-0000-0000-0000-000000000001'});
    assert.equal(res.status,403);
  });
  await check('foreign origin billing denied',async () => {
    const res=await request('/api/stripe/checkout',{method:'POST',
      headers:{origin:'https://attacker.invalid','content-type':'application/json'},
      body:JSON.stringify({plan:'starter',paymentAuthorization:true})});
    assert.equal(res.status,403);
  });
  await check('Stripe webhook disabled on QA',async () => {
    const res=await request('/api/stripe/webhook',{method:'POST',
      headers:{'content-type':'application/json'},body:'{}'});
    assert.equal(res.status,503);
  });
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const results = await probeEnterpriseQa(process.env.QA_BASE_URL,
      fetch,process.env.VERCEL_AUTOMATION_BYPASS_SECRET || '');
    for (const row of results) console.log((row.ok?'PASS ':'FAIL ')+row.case+
      (row.ok?'':' — '+row.reason));
    const failed=results.filter(r=>!r.ok);
    console.log('QA_HTTP_RESULTS: '+(results.length-failed.length)+'/'+results.length);
    if(failed.length)process.exitCode=1;
  } catch(e) { console.error('QA_HTTP_BLOCKED: '+e.message);process.exitCode=1; }
}
