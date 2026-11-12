#!/usr/bin/env node
/** Offline report only; consumes a previously generated Garciloga snapshot. */
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {auditSiteTopics} from '../lib/nara/site-topic-audit.mjs';

const file=resolve(process.cwd(),'.cache/nara-site-snapshot.json');
const snapshot=JSON.parse(await readFile(file,'utf8'));
if(snapshot.source!=='https://garciloga.com'||!Array.isArray(snapshot.pages)||
  snapshot.pages.length===0)throw Error('GARCILOGA_SNAPSHOT_UNAVAILABLE');
const topics=auditSiteTopics(snapshot.pages);
const uncovered=topics.filter(topic=>topic.status==='not_documented').map(t=>t.label);
console.log(JSON.stringify({
  source:snapshot.source,generatedAt:snapshot.generatedAt,
  publicPagesLoaded:snapshot.pages.length,
  topicsMentioned:topics.length-uncovered.length,
  topicsWithNoIndexedEvidence:uncovered.length,
  topics,note:'A term appearing on the site does not verify any feature, its quality or deployment.'
},null,2));
