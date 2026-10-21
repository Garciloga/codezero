/**
 * Static launch checks for F10, F12 and F13. They read repository files only:
 * evidence that configuration is in place, not proof of behavior in production.
 * Each check returns the list of failures; an empty list is a PASS.
 */
const has = (text, pattern) => pattern.test(text);

export function platformConfigFailures(read) {
  const failures = [];
  const config = read('next.config.ts');
  for (const header of ['X-Content-Type-Options', 'X-Frame-Options', 'Content-Security-Policy', 'Referrer-Policy', 'Permissions-Policy'])
    if (!config.includes(`"${header}"`)) failures.push(`next.config.ts missing ${header}`);
  if (!has(config, /frame-ancestors 'none'/)) failures.push("CSP must keep frame-ancestors 'none'");
  if (!has(config, /object-src 'none'/)) failures.push("CSP must keep object-src 'none'");
  if (!has(config, /source:\s*"\/api\/:path\*",\s*headers:\s*privateApiHeaders/)) failures.push('API responses must stay private/no-store');
  let vercel;
  try { vercel = JSON.parse(read('vercel.json')); } catch { failures.push('vercel.json is not valid JSON'); return failures; }
  const branches = vercel?.git?.deploymentEnabled ?? {};
  for (const [branch, enabled] of Object.entries(branches))
    if (/^(sandbox|release)\//.test(branch) && enabled !== false) failures.push(`preview deployments must stay disabled for ${branch}`);
  if (branches.main === false) failures.push('main must remain deployable');
  return failures;
}

export function androidReleaseFailures(read) {
  const failures = [];
  const manifest = read('mobile/android/app/src/main/AndroidManifest.xml');
  const gradle = read('mobile/android/app/build.gradle.kts');
  const network = read('mobile/android/app/src/main/res/xml/network_security_config.xml');
  if (!has(manifest, /android:usesCleartextTraffic="false"/)) failures.push('cleartext traffic must be disabled');
  if (!has(manifest, /android:allowBackup="false"/)) failures.push('backups must be disabled');
  if (!has(network, /cleartextTrafficPermitted="false"/)) failures.push('network security config must block HTTP');
  if (!has(gradle, /getByName\("release"\)\s*\{\s*isDebuggable\s*=\s*false/)) failures.push('release build must not be debuggable');
  if (!has(gradle, /require\(garcilogaUrl\.startsWith\("https:\/\/"\)\)/)) failures.push('release URL must be HTTPS');
  if (has(gradle, /(?:sk|rk)_(?:live|test)_|storePassword\s*=\s*"[^"$]/)) failures.push('no keys or signing passwords in Gradle source');
  return failures;
}

export const LEGAL_PAGES = ['app/(public)/terms/page.tsx', 'app/(public)/privacy/page.tsx', 'app/(public)/refunds/page.tsx'];

export function legalPagesFailures(read) {
  const failures = [];
  for (const path of LEGAL_PAGES) {
    let page;
    try { page = read(path); } catch { failures.push(`${path} is missing`); continue; }
    if (!has(page, /export default/)) failures.push(`${path} has no page component`);
  }
  const sitemap = read('app/sitemap.ts');
  for (const route of ['/terms', '/privacy', '/refunds'])
    if (!sitemap.includes(route)) failures.push(`sitemap must list ${route}`);
  return failures;
}

export const STATIC_CHECKS = {
  'static:platform-config': platformConfigFailures,
  'static:android-release': androidReleaseFailures,
  'static:legal-pages': legalPagesFailures
};
