#!/usr/bin/env node
/**
 * Manual source-only learning pipeline.
 * Usage: node scripts/nara-site-learn.mjs --max-pages=250
 * A local snapshot is produced; it does not modify production or any tenant data.
 */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {crawlSite,discoverSitePages,reconcileSnapshot} from '../lib/nara/site-crawler.mjs';
import {auditSiteCoverage} from '../lib/nara/site-coverage.mjs';

const args=process.argv.slice(2);
const maxArg=args.find(arg=>arg.startsWith('--max-pages='));
const maxPages=maxArg?Number(maxArg.slice('--max-pages='.length)):250;
if(!Number.isSafeInteger(maxPages)||maxPages<1||maxPages>1000)throw Error('MAX_PAGES_MUST_BE_1_TO_1000');
const output=resolve(process.cwd(),'.cache/nara-site-snapshot.json');
let previous=null;
try{previous=JSON.parse(await readFile(output,'utf8'));}catch{}
// A homepage fallback is not a verified crawl of the entire public website.
const discovered=await discoverSitePages({strict:true});
if(discovered.length>1000)throw Error('SITEMAP_EXCEEDS_SAFE_LIMIT');
if(discovered.length>maxPages)throw Error('INCREASE_MAX_PAGES_TO_COVER_ALL_PUBLIC_URLS');
const scan=await crawlSite({seedUrls:discovered,maxPages,followLinks:false});
const snapshot=reconcileSnapshot(previous,scan);
const audit=auditSiteCoverage(discovered,snapshot.pages.map(page=>({
  url:page.url,last_checked_at:page.checkedAt,content_sha256:page.hash
})),{sitemapVerified:true});
await mkdir(dirname(output),{recursive:true});
await writeFile(output,JSON.stringify(snapshot,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({
  output,pagesDiscovered:discovered.length,pagesIndexed:snapshot.pages.length,
  pagesVisited:scan.scanned,skipped:scan.skipped.length,
  failures:scan.failures.length,truncated:scan.truncated,
  publicCoveragePercent:audit.coveragePercent,
  complete:audit.complete&&snapshot.complete,
  warning:audit.complete&&snapshot.complete?null:
    'Some public sitemap pages are missing, skipped, stale or failed. NOT complete.'
},null,2));
if(!audit.complete||!snapshot.complete)process.exitCode=2;
