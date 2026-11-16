#!/usr/bin/env node
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import artifact from '../lib/nara/models/ranker-v1.json' with {type:'json'};
import {hash,publicNeuralCorpus} from './lib/nara-neural-dataset.mjs';
import {validateChallenge,evaluateChallenge} from './lib/nara-neural-challenge.mjs';
const fixture=await readFile(new URL('../docs/nara/neural-challenge-v1.json',import.meta.url),'utf8');
const challenge=JSON.parse(fixture);
const regression=JSON.parse(await readFile(new URL('../docs/nara/usage-guide-questions.json',import.meta.url),'utf8'));
const {pages,corpusHash}=publicNeuralCorpus();
if(corpusHash!==artifact.provenance.corpusHash||hash(artifact.model.weights)!==artifact.weightsHash)
  throw Error('CHALLENGE_MODEL_OR_CORPUS_CHANGED');
validateChallenge(challenge,artifact,regression);
const report={model:artifact.id,weightsHash:artifact.weightsHash,corpusHash,fixtureHash:hash(fixture),
  authorship:challenge.authorship,liveWebsiteVerified:false,
  limitation:'Post-training source-selection check written by Codex, not a blind human evaluation or conversational accuracy metric.',
  ...evaluateChallenge(challenge,artifact,pages)};
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile('.cache/nara-neural/challenge.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,records:undefined},null,2));
if(!report.passed)process.exitCode=2;
