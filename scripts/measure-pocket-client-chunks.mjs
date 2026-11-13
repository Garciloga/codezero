import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import {gzipSync} from 'node:zlib';

// Build-artifact measurement only; does not start Next, a browser, or a session.
const build = resolve(process.argv[2] ?? '.next'), context = {};
runInNewContext(readFileSync(resolve(build, 'server/app/mobile/page_client-reference-manifest.js'), 'utf8'), context);
const manifest = Object.values(context.__RSC_MANIFEST)[0];
const entry = Object.entries(manifest.clientModules).find(([path]) => path.endsWith('/app/mobile/mobile-toolkit.tsx'));
if (!entry) throw Error('MobileToolkit client reference missing');
const chunks = [...new Set(entry[1].chunks)].map(url => {
  if (!url.startsWith('/_next/static/chunks/') || !url.endsWith('.js')) throw Error('Unexpected chunk URL');
  const data = readFileSync(resolve(build, url.slice('/_next/'.length)));
  return {url, bytes: data.length, gzipBytes: gzipSync(data).length};
});
console.log(JSON.stringify({scope: 'unique JS chunks declared for MobileToolkit by the Next client-reference manifest; includes shared/runtime code, not total page/network bytes',
  chunks, bytes: chunks.reduce((sum, c) => sum + c.bytes, 0), gzipBytes: chunks.reduce((sum, c) => sum + c.gzipBytes, 0)}, null, 2));
