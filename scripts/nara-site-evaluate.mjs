#!/usr/bin/env node
/**
 * Offline accuracy evaluation. No network, no AI API and no production writes.
 * Run AFTER a real site snapshot and human review of each expected citation.
 */
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {evaluateSiteQuestions} from '../lib/nara/site-evaluation.mjs';

const root=process.cwd();
const [snapshotFile,casesFile]=[
 resolve(root,'.cache/nara-site-snapshot.json'),
 resolve(root,(process.argv.find(a=>a.startsWith('--cases='))||'--cases=docs/nara/native-ai-golden-cases.json').slice(8))
];
const snapshot=JSON.parse(await readFile(snapshotFile,'utf8'));
const cases=JSON.parse(await readFile(casesFile,'utf8'));
if(snapshot.source!=='https://garciloga.com'||!Array.isArray(snapshot.pages)||
   snapshot.pages.length===0)throw Error('UNVERIFIED_GARCILOGA_SNAPSHOT');
if(!Array.isArray(cases))throw Error('INVALID_GOLDEN_CASES');
const provisional=process.argv.includes('--include-unreviewed');
const report=evaluateSiteQuestions(snapshot.pages,cases,{includeUnreviewed:provisional});
console.log(JSON.stringify({
  source:snapshot.source,generatedAt:snapshot.generatedAt,
  pagesLoaded:snapshot.pages.length,...report
},null,2));
if(!report.sufficientCases||report.falsePositive>0||(!provisional&&report.correct<report.evaluated))process.exitCode=2;
