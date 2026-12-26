import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildReflection} from './lib/nara-reflection-v19.mjs';
import {planLearning} from './lib/nara-supervised-learning-v20.mjs';
import {createGoalAgenda} from './lib/nara-goal-agenda-v36.mjs';
const root=new URL('../docs/nara/',import.meta.url),paths={audit:'evaluation-v15-report.json',special:'v16-specialized-executed.json',identity:'v33-identity-executed.json',environment:'v34-environment-executed.json'},art={};
for(const [k,f] of Object.entries(paths)){const b=readFileSync(new URL(f,root));art[k]={sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),data:JSON.parse(b)};}
const p=Object.fromEntries(Object.entries(art).map(([k,v])=>[k,v.sha])),reflection=buildReflection(art.audit.data,art.special.data,{audit:{sha:p.audit},special:{sha:p.special}}),i=art.identity.data,e=art.environment.data,propose=createGoalAgenda(reflection,planLearning,i,e,p),a=propose({limit:20}),b=propose({limit:2});
if(a.goalCount!==6||a.historicalGap.eligibleReview!==930||a.historicalGap.uncertifiedCandidates!==69||a.reviewSample.length!==30||a.productionApproved||a.actions.length)throw Error('V36_REGRESSION');console.log(JSON.stringify(a,null,2));
