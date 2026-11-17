#!/usr/bin/env node
/**
 * Public-only QA crawler. No authentication, redirects, private paths or writes
 * to production. Generates evidence for independent review; does not certify.
 */
import {mkdirSync,writeFileSync} from 'node:fs';
import {crawlPublicUsageGuides} from './lib/nara-public-live-guide-crawl.mjs';

const report=await crawlPublicUsageGuides();
const cache=new URL('../.cache/',import.meta.url);
mkdirSync(cache,{recursive:true});
writeFileSync(new URL('nara-public-live-guide-crawl.json',cache),
 JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({
 guideCount:report.guideCount,
 verifiedPublicGuideCount:report.verifiedPublicGuideCount,
 failures:report.failures,complete:report.complete,
 sitemapStatus:report.sitemapStatus,sitemapError:report.sitemapError,
 productionCertified:false,
 artifact:'.cache/nara-public-live-guide-crawl.json'
},null,2));
// A partial or blocked crawl is never promoted as 63 verified pages.
if(!report.complete||!report.publicSitemapParsed)process.exitCode=2;
