#!/usr/bin/env node
/**
 * Manual source-only learning pipeline.
 * Usage: node scripts/nara-site-learn.mjs --max-pages=250
 * A local snapshot is produced; it does not modify production or any tenant data.
 */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {crawlSite,reconcileSnapshot} from '../lib/nara/site-crawler.mjs';

const args=process.argv.slice(2);
const maxArg=args.find(arg=>arg.startsWith('--max-pages='));
const maxPages=maxArg?Number(maxArg.slice('--max-pages='.length)):250;
if(!Number.isSafeInteger(maxPages)||maxPages<1||maxPages>1000)throw Error('MAX_PAGES_MUST_BE_1_TO_1000');
const output=resolve(process.cwd(),'.cache/nara-site-snapshot.json');
let previous=null;
try{previous=JSON.parse(await readFile(output,'utf8'));}catch{}
const scan=await crawlSite({maxPages});
const snapshot=reconcileSnapshot(previous,scan);
await mkdir(dirname(output),{recursive:true});
await writeFile(output,JSON.stringify(snapshot,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({
  output,pagesIndexed:snapshot.pages.length,pagesVisited:scan.scanned,
  failures:scan.failures.length,complete:snapshot.complete,
  warning:snapshot.complete?null:'Some pages were not indexed; the snapshot is NOT complete.'
},null,2));
if(scan.failures.length||scan.truncated)process.exitCode=2;
