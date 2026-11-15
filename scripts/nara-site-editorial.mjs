#!/usr/bin/env node
/** Offline editorial gap report from the local public snapshot. No network, no writes to QA. */
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {buildEditorialReport,renderEditorialReport} from '../lib/nara/site-editorial-report.mjs';
import {evaluateSiteQuestions} from '../lib/nara/site-evaluation.mjs';

const root=process.cwd();
const snapshot=JSON.parse(await readFile(resolve(root,'.cache/nara-site-snapshot.json'),'utf8'));
if(snapshot.source!=='https://garciloga.com'||!Array.isArray(snapshot.pages)||!snapshot.pages.length)
  throw Error('UNVERIFIED_GARCILOGA_SNAPSHOT');
const cases=JSON.parse(await readFile(resolve(root,'docs/nara/native-ai-golden-cases.json'),'utf8'));
const evaluation=evaluateSiteQuestions(snapshot.pages,cases,{includeUnreviewed:true});
const report=buildEditorialReport(snapshot.pages,{failedCases:evaluation.failures});
const date=new Date().toISOString().slice(0,10);
const out=process.argv.find(a=>a.startsWith('--out='))?.slice(6);
const markdown=renderEditorialReport(report,date);
if(out)await writeFile(resolve(root,out),markdown);else process.stdout.write(markdown);
