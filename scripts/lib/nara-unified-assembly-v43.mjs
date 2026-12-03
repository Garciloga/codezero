/** V43: local editorial extension; known-bank candidates only. */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createCognitiveKernel} from './nara-cognitive-v24.mjs';
import {assembleOffline} from './nara-unified-assembly-v39.mjs';

const FILES={
 audit:['evaluation-v15-report.json','f7f27958bd19c2248fbf7994a754ba6fccc6d5ee'],
 special:['v16-specialized-executed.json','add212dd69b5320efb7116ef55ac326429c724c0'],
 composer:['answers-v11-candidate.json','be1996bfddaa753f1ed05fd1c021439f42012441'],
 index:['v42-index-comparison.json','92eab1b50d44c9ca71c4084ed7d6bbbcd34ce6a5'],
 v9:['reasoning-v9-candidate.json','2e48ba603c3a569dec3286589e049a132c6f144c'],
 graph:['semantic-v8-candidate.json','3457dea4271dfc8bcd9d5e984e3a5254d48a9c1f'],
 neural:['neural-intents-v7-candidate.json','f151ec627bbec2290d53614ed2f5fec3a2bd04e1'],
 learning:['learning-v10-candidate.json','7fc1090126dde04c13a5ca484b29e994fa8dd74c'],
 aliases:['v13-editorial-paraphrases.json','5dfb70e93ee44ebe00c5ab7b1bbafd8d69974f5e'],
 specialAliases:['v16-specialized-aliases.json','68e2d71833be9afa9927c0323d5bbfdd92ac5072'],
 bank:['customer-questions-1000.json','5fdf2b05c3d961f2fa2fa6b925b446042678c5b4']
};
export function assembleExpandedOffline({scope='session_V43A',ttlMs=1000}={}){
 const root=new URL('../../docs/nara/',import.meta.url),d={provenance:{}};
 for(const [key,[file,expected]] of Object.entries(FILES)){
  const b=readFileSync(new URL(file,root)),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
  if(sha!==expected)throw Error('V43_PIN_MISMATCH:'+key);
  d[key]=JSON.parse(b);d.provenance[key]={path:'docs/nara/'+file,sha};
 }
 if(!Array.isArray(d.bank.cases)||d.bank.cases.length!==1000||new Set(d.bank.cases.map(r=>r.id)).size!==1000)throw Error('V43_BANK');
 const raw=readFileSync(new URL('v43-editorial-candidates.json',root)),batchSha=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
 if(batchSha!=='1a0be8fc657a4ed5f1d764ae661c9c4448853c66')throw Error('V43_BATCH_PIN');
 const batch=JSON.parse(raw),existing=new Set([...d.aliases.entries,...d.specialAliases.entries].map(x=>x.id));
 if(batch.id!=='nara-v43-editorial-candidates-001'||batch.schema!==1||batch.candidateBlobSha!==d.provenance.composer.sha||batch.indexBlobSha!==d.provenance.index.sha||batch.bankBlobSha!==d.provenance.bank.sha||batch.scope!=='editorial_candidates_from_known_evaluation_bank_not_holdout'||batch.independentCertified!==0||batch.productionApproved!==false||!Array.isArray(batch.entries)||batch.entries.length!==33||batch.entries.some(e=>existing.has(e.id))||new Set(batch.entries.map(e=>e.id)).size!==batch.entries.length||existing.size+batch.entries.length>100)throw Error('V43_BATCH_INVALID');
 const editorial=createCognitiveKernel({...d,aliases:{...d.aliases,entries:[...d.aliases.entries,...batch.entries]}}),assembled=assembleOffline({scope,ttlMs,question:editorial});
 return {...assembled,editorial,bank:d.bank,editorialProvenance:d.provenance};
}
