import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {selfModel} from './lib/nara-self-model-v17.mjs';
import {buildFunctionalIdentity} from './lib/nara-functional-identity-v33.mjs';
const root=new URL('../docs/nara/',import.meta.url),paths={audit:'evaluation-v15-report.json',special:'v16-specialized-executed.json',integration:'v24-integration-executed.json',adaptive:'v30-adaptive-review-executed.json',solver:'v32-problem-solver-executed.json'};
const artifacts={};for(const [k,f] of Object.entries(paths)){const b=readFileSync(new URL(f,root));artifacts[k]={sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),data:JSON.parse(b)};}
const audit=artifacts.audit.data,special=artifacts.special.data,inspect=buildFunctionalIdentity(audit,special,artifacts,selfModel),overview=inspect('overview').result;
if(overview.identity.version!==33||overview.knowledge.candidatePreviews.value!==69||overview.limits.subjectiveConsciousness!=='not_demonstrated'||overview.productionApproved||overview.actions.length)throw Error('V33_REGRESSION');console.log(JSON.stringify(inspect('overview'),null,2));
