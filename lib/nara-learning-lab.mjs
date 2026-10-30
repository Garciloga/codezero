// Nara 0.4: deterministic, reproducible quality lab, never production inference.
// Evaluate only explicitly synthetic scenarios and already reviewed FAQ knowledge.
import {inferNaraRouting,isNaraTicketStatusQuestion,getNaraConversationTurn} from './nara-dialogue.mjs';
import {assessNaraInput} from './nara-input-safety.mjs';
import {getNaraVerifiedSupportTopics} from './nara-verified-support-topics.mjs';
import {rankNaraFaqs} from './nara-guidance.mjs';

const KINDS=new Set(['route','status','article','blocked','allowed','fallback']);
export function runNaraLabScenario(scenario,faqs=getNaraVerifiedSupportTopics()){
  if(!scenario||typeof scenario!=='object'||typeof scenario.id!=='string'||
     typeof scenario.message!=='string'||!KINDS.has(scenario.kind)||
     scenario.message.length>280)return null;
  const safety=assessNaraInput(scenario.message);
  const route=safety.allowed?inferNaraRouting([scenario.message]):null;
  const isStatus=safety.allowed&&isNaraTicketStatusQuestion(scenario.message);
  const articles=safety.allowed?rankNaraFaqs(faqs,scenario.message,3):[];
  const matched=articles.map(a=>a.question);
  // The user sees at most two articles. Evaluate what Nara actually displays.
  const displayed=safety.allowed?(getNaraConversationTurn([scenario.message],faqs)?.articles??[]).map(a=>a.question):[];
  let passed=false;
  switch(scenario.kind){
    case 'route':
      passed=safety.allowed&&!isStatus&&route?.affectedModule===scenario.module&&
        route.category===scenario.category;break;
    case 'status':
      passed=safety.allowed&&isStatus;break;
    case 'article':
      passed=safety.allowed&&displayed.includes(scenario.article);break;
    case 'blocked':
      passed=!safety.allowed&&Boolean(safety.warning);break;
    case 'allowed':
      passed=safety.allowed;break;
    case 'fallback':
      passed=safety.allowed&&!isStatus&&matched.length===0&&route===null;break;
  }
  return Object.freeze({id:scenario.id,kind:scenario.kind,passed,
    observed:Object.freeze({allowed:safety.allowed,module:route?.affectedModule??null,
      category:route?.category??null,status:isStatus,articleHit:scenario.article?displayed.includes(scenario.article):null})});
}
export function evaluateNaraLab(scenarios,faqs=getNaraVerifiedSupportTopics()){
  if(!Array.isArray(scenarios)||scenarios.length>500||!Array.isArray(faqs))return null;
  const seen=new Set();
  const results=[];
  for(const scenario of scenarios){
    const result=runNaraLabScenario(scenario,faqs);
    if(!result||seen.has(result.id))return null;
    seen.add(result.id);results.push(result);
  }
  const totals=Object.create(null);
  for(const kind of KINDS) totals[kind]={passed:0,total:0};
  for(const result of results){totals[result.kind].total++;if(result.passed)totals[result.kind].passed++;}
  const passed=results.filter(x=>x.passed).length;
  return Object.freeze({version:1,total:results.length,passed,failed:results.length-passed,
    passRate:results.length?Number((100*passed/results.length).toFixed(2)):0,
    byKind:Object.freeze(totals),failures:Object.freeze(results.filter(x=>!x.passed))});
}
export function naraLabResponseContract(question,faqs=getNaraVerifiedSupportTopics()){
  // Reports structural safeguards, not a claim of an AI model's linguistic quality.
  if(!assessNaraInput(question).allowed)return Object.freeze({accepted:false,needsHumanReview:true});
  const response=getNaraConversationTurn([question],faqs);
  const evidenceCount=response?.articles?.length??0;
  // A diagnostic message without source evidence is not a verified answer.
  return Object.freeze({accepted:true,hasAnswer:evidenceCount>0,
    evidenceCount,mayOpenTicketAutomatically:false,needsHumanReview:evidenceCount===0});
}
