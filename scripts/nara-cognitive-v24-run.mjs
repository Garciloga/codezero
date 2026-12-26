import {mkdirSync,writeFileSync} from 'node:fs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createCognitiveKernel} from '../scripts/lib/nara-cognitive-v24.mjs';
const root=new URL('../',import.meta.url),files={"audit":"evaluation-v15-report.json","special":"v16-specialized-executed.json","composer":"answers-v11-candidate.json","graph":"semantic-v8-candidate.json","index":"v12-index-comparison.json","neural":"neural-intents-v7-candidate.json","learning":"learning-v10-candidate.json","aliases":"v13-editorial-paraphrases.json","specialAliases":"v16-specialized-aliases.json","bank":"customer-questions-1000.json","v9":"reasoning-v9-candidate.json"},d={provenance:{}};
for(const [k,f] of Object.entries(files)){const path='docs/nara/'+f,b=readFileSync(new URL(path,root));d[k]=JSON.parse(b);d.provenance[k]={path,sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};}
const kernel=createCognitiveKernel(d);

const stats={candidate:0,abstained:0,rejected:0},rows=[];
for(const row of d.bank.cases){const r=kernel({kind:'question',question:row.question});if(r.productionApproved!==false||r.actions.length!==0||r.requiresIndependentReview!==true)throw Error('V24_BOUNDARY');if(r.status==='candidate_requires_review')stats.candidate++;else if(r.status==='insufficient_evidence')stats.abstained++;else stats.rejected++;rows.push({id:row.id,status:r.status});}
if(rows.length!==1000||new Set(rows.map(r=>r.id)).size!==1000||stats.candidate!==d.special.after||stats.abstained!==1000-d.special.after||stats.rejected!==0)throw Error('V24_BANK_REGRESSION:'+JSON.stringify(stats));

const report={id:'nara-v24-integrated-bank',stats,rows,provenance:d.provenance,productionApproved:false,independentCertified:0,liveVerified:false};
const dir=new URL('.cache/',root);mkdirSync(dir,{recursive:true});writeFileSync(new URL('nara-cognitive-v24.json',dir),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log(JSON.stringify({...report,rows:undefined},null,2));
