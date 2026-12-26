#!/usr/bin/env node
// Local synthetic/public workload. No sessions, databases, server credentials or network.
import {performance} from 'node:perf_hooks';
import {mkdir,writeFile} from 'node:fs/promises';
import {publicNeuralCorpus,hash} from './lib/nara-neural-dataset.mjs';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';
import {runNeuralRetrieval} from '../lib/nara/neural-runtime.mjs';
const {pages,corpusHash}=publicNeuralCorpus();
const questions=['¿Cómo pido vacaciones?','¿Cómo subo un archivo a mi carpeta?',
  '¿Cómo cambio mi contraseña?','¿Cuál es la capital de Francia?'];
const repeats=15;
const measure=(fn,fresh=false)=>{
  const evidence=()=>fresh?pages.map(page=>({...page})):pages;
  for(let i=0;i<3;i++)for(const question of questions)fn(question,evidence());
  const durations=[],answers=[];
  for(let i=0;i<repeats;i++)for(const question of questions){
    const start=performance.now(),answer=fn(question,evidence());durations.push(performance.now()-start);
    answers.push(hash(answer));
  }
  durations.sort((a,b)=>a-b);
  return {requests:durations.length,medianMs:durations[Math.floor(durations.length/2)],
    p95Ms:durations[Math.ceil(durations.length*0.95)-1],answersHash:hash(answers)};
};
const report={node:process.version,pages:pages.length,corpusHash,
  workload:'Four fixed public/synthetic questions, three warmups, fifteen repeats; local CPU only.',
  lexical:measure((q,p)=>siteAnswerTrained(p,q)),neural:measure((q,p)=>runNeuralRetrieval(p,q).answer),
  freshPages:{lexical:measure((q,p)=>siteAnswerTrained(p,q),true),neural:measure((q,p)=>runNeuralRetrieval(p,q).answer,true)},
  limitation:'Local CPU workload with reused and fresh page objects; not Vercel latency, concurrency, production capacity or an SLA.'};
await mkdir('.cache/nara-neural',{recursive:true});
await writeFile('.cache/nara-neural/performance.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
