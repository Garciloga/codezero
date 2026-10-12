#!/usr/bin/env node
/**
 * Opt-in, unauthenticated transport smoke tests against fixed loopback targets.
 * No credentials, DB queries, writes, redirects or cloud calls are performed.
 * PASS means a local service answered; it never certifies a user journey.
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const TARGETS = Object.freeze([
  Object.freeze({ id: 'AUTH_LOCAL', url: 'http://127.0.0.1:54321/auth/v1/health' }),
  Object.freeze({ id: 'MAILPIT_LOCAL', url: 'http://127.0.0.1:54324/' }),
  Object.freeze({ id: 'WEB_LOCAL', url: 'http://127.0.0.1:3000/login' }),
]);

function allowedLocalRedirect(location, baseUrl) {
  if (!location) return false;
  try {
    const next = new URL(location, baseUrl);
    const base = new URL(baseUrl);
    return next.protocol === 'http:' && next.origin === base.origin &&
      !next.username && !next.password;
  } catch { return false; }
}

/** Inject fetch in tests; never follow redirects or report error URLs/bodies. */
export async function smokeLocalServices(fetchImpl, { timeoutMs = 4000 } = {}) {
  if (typeof fetchImpl !== 'function' || !Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000) {
    throw new Error('INVALID_LOCAL_SMOKE_OPTIONS');
  }
  const checks = await Promise.all(TARGETS.map(async ({ id, url }) => {
    try {
      const res = await fetchImpl(url, {
        method: 'GET', redirect: 'manual', cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      });
      const status = Number(res?.status);
      const isRedirect = status >= 300 && status < 400;
      const redirectAllowed = isRedirect && id === 'WEB_LOCAL' &&
        allowedLocalRedirect(res.headers?.get?.('location'), url);
      const ok = status >= 200 && status < 300 || redirectAllowed;
      return {
        id, ok, status: Number.isInteger(status) && status >= 100 && status <= 599 ? status : null,
        code: ok ? 'LOCAL_SERVICE_RESPONDED' : isRedirect ? 'UNEXPECTED_REDIRECT' : 'LOCAL_SERVICE_NOT_READY',
      };
    } catch {
      return { id, ok: false, status: null, code: 'LOCAL_SERVICE_UNREACHABLE' };
    }
  }));
  return {
    scope: 'UNAUTHENTICATED_LOCAL_TRANSPORT_ONLY',
    transport_ready: checks.every(check => check.ok),
    checks,
    e2e_certified: false,
    commercial_release_approved: false,
    production_approved: false,
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 3 || process.argv[2] !== '--run') throw new Error('USAGE');
    // Newer Node versions may honor HTTP(S)_PROXY with this opt-in. Never allow
    // a proxy to intercept even loopback smoke checks.
    if (process.env.NODE_USE_ENV_PROXY === '1') throw new Error('PROXY_MODE_FORBIDDEN');
    execFileSync(process.execPath, [fileURLToPath(new URL('./garciloga-local-qa-preflight.mjs', import.meta.url))], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      stdio: 'pipe', timeout: 12000,
    });
    const report = await smokeLocalServices(fetch);
    console.log(JSON.stringify(report, null, 2));
    if (!report.transport_ready) process.exitCode = 2;
  } catch (error) {
    // Never output provider/network exception details or secret-bearing stderr.
    const code = error?.message === 'USAGE' ? 'USAGE_REQUIRES_EXPLICIT_RUN' :
      error?.message === 'PROXY_MODE_FORBIDDEN' ? 'PROXY_MODE_FORBIDDEN' : 'LOCAL_PREFLIGHT_FAILED';
    console.log(JSON.stringify({ scope: 'UNAUTHENTICATED_LOCAL_TRANSPORT_ONLY', transport_ready: false,
      checks: [], code, e2e_certified: false, commercial_release_approved: false, production_approved: false }));
    process.exitCode = 2;
  }
}
