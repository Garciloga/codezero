import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildReflection} from './lib/nara-reflection-v19.mjs';
import {planLearning} from './lib/nara-supervised-learning-v20.mjs';
import {createGoalAgenda} from './lib/nara-goal-agenda-v36.mjs';
import {createInitiativeEngine} from './lib/nara-initiative-v37.mjs';
const root=new URL('../docs/nara/',import.meta.url),paths={audit:'evaluation-v15-report.json',special:'v16-specialized-executed.json',identity:'v33-identity-executed.json',environment:'v34-environment-executed.json',index:'v12-index-comparison.json'},art={};
for(const [k,f] of Object.entries(paths)){const b=readFileSync(new URL(f,root));art[k]={sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),data:JSON.parse(b)};}
const p=Object.fromEntries(Object.entries(art).filter(([k])=>k!=='index').map(([k,v])=>[k,v.sha])),reflection=buildReflection(art.audit.data,art.special.data,{audit:{sha:p.audit},special:{sha:p.special}}),propose=createGoalAgenda(reflection,planLearning,art.identity.data,art.environment.data,p),manifest=art.index.data,initiate=createInitiativeEngine(propose,reflection,manifest),a=initiate({limit:6,batchSize:10}),b=initiate({limit:1,batchSize:1});
if(a.goalsConsidered!==6||a.proposals.length!==2||a.proposals[0].targets.length!==1||a.proposals[1].targets.length!==10||a.blocked.length!==4||a.productionApproved||a.actions.length)throw Error('V37_REGRESSION');console.log(JSON.stringify(a,null,2));
