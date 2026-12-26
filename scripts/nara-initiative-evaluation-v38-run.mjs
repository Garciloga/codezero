import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildReflection} from './lib/nara-reflection-v19.mjs';
import {planLearning} from './lib/nara-supervised-learning-v20.mjs';
import {createGoalAgenda} from './lib/nara-goal-agenda-v36.mjs';
import {createInitiativeEngine} from './lib/nara-initiative-v37.mjs';
import {createInitiativeEvaluator} from './lib/nara-initiative-evaluation-v38.mjs';
const root=new URL('../docs/nara/',import.meta.url),paths={audit:'evaluation-v15-report.json',special:'v16-specialized-executed.json',identity:'v33-identity-executed.json',environment:'v34-environment-executed.json',index:'v12-index-comparison.json'},art={};
for(const [k,f] of Object.entries(paths)){const b=readFileSync(new URL(f,root));art[k]={sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),data:JSON.parse(b)};}
const p=Object.fromEntries(Object.entries(art).filter(([k])=>k!=='index').map(([k,v])=>[k,v.sha])),reflection=buildReflection(art.audit.data,art.special.data,{audit:{sha:p.audit},special:{sha:p.special}}),propose=createGoalAgenda(reflection,planLearning,art.identity.data,art.environment.data,p),initiate=createInitiativeEngine(propose,reflection,art.index.data),engine=createInitiativeEvaluator(initiate);
const q={limit:6,batchSize:10},small={limit:6,batchSize:5},guard={limit:1,batchSize:10},wrap=request=>({request,observed:initiate(request)}),a=wrap(q),b=wrap(small),c=wrap(guard),v=engine.evaluate(a),cmp=engine.compare(a,b);
if(v.status!=='consistent_candidate_for_human_review'||v.metrics.totalTargets!==11||cmp.status!=='human_tradeoff_review'||cmp.preferred!==null||v.productionApproved||v.actions.length)throw Error('V38_REGRESSION');console.log(JSON.stringify({evaluation:v,comparison:cmp},null,2));
