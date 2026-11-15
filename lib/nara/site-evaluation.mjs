/**
 * Human-verified evaluation of Nara's extractive knowledge engine.
 * No user conversations or private company records are accepted as test data.
 */
import {siteUrl,normalizeText} from './site-brain.mjs';
import {asksForPrice,siteAnswerTrained,statesPrice} from './site-retrieval-v2.mjs';

export function evaluateSiteQuestions(pages,cases,{minimumForScore=30,includeUnreviewed=false}={}){
  if(!Array.isArray(cases))throw Error('INVALID_EVALUATION_SET');
  const approved=cases.filter(item=>(includeUnreviewed||item?.reviewed===true)&&item?.publicOnly===true&&
    typeof item.question==='string'&&item.question.length>=8&&item.question.length<=280&&
    typeof item.module==='string'&&item.module.length>=2&&item.module.length<=60&&
    (item.expectedStatus==='insufficient_evidence'||
      (item.expectedStatus==='grounded_excerpt'&&typeof item.expectedUrl==='string'&&
        siteUrl(item.expectedUrl)===item.expectedUrl)));
  const capped=approved.slice(0,300);
  let correct=0,falsePositive=0,missed=0,wrongSource=0,wrongPassage=0,incomplete=0,sourceCorrect=0,answered=0,abstainExpected=0,abstainCorrect=0;
  const contains=(answer,expected)=>normalizeText(answer).includes(normalizeText(expected));
  const times=[];
  const perModule=new Map();
  const failures=[];
  for(const item of capped){
    const t0=performance.now();
    const actual=siteAnswerTrained(pages,item.question);
    times.push(performance.now()-t0);
    let passed=false,reason='';
    const accepted=new Set([item.expectedUrl,...(Array.isArray(item.acceptableUrls)?item.acceptableUrls:[])]);
    if(actual.status==='grounded_excerpt')answered++;
    if(item.expectedStatus==='insufficient_evidence'){
      abstainExpected++;
      passed=actual.status==='insufficient_evidence';
      if(passed)abstainCorrect++;
      if(!passed){falsePositive++;reason='false_positive';}
    }else if(actual.status!=='grounded_excerpt'){
      missed++;reason='missed';
    }else if(!accepted.has(actual.sources[0]?.url)){
      wrongSource++;reason='wrong_source';
    }else if((sourceCorrect++,false)){
    }else if(item.expectedAnswerContains&&!contains(actual.answer,item.expectedAnswerContains)){
      wrongPassage++;reason='wrong_passage';
    }else if(
      // Completeness. Lists: every expected element must be in the answer, and a
      // question that states a count needs at least that many lines. Prices: a
      // price question is complete only with a published figure, unless the case
      // explicitly expects the "no published price" notice.
      (Array.isArray(item.expectedAnswerContainsAll)&&
        !item.expectedAnswerContainsAll.every(expected=>typeof expected==='string'&&contains(actual.answer,expected)))||
      (actual.asked?.list&&actual.asked.listCount&&actual.answer.split('\n').length<actual.asked.listCount)||
      (asksForPrice(item.question)&&(item.expectedNoPublishedPrice===true
        ?actual.answerMode!=='no_published_price'
        :!statesPrice(actual.answer)||actual.answerMode==='no_published_price'))){
      incomplete++;reason='incomplete';
    }else passed=true;
    if(passed)correct++;
    const stat=perModule.get(item.module)||{module:item.module,total:0,correct:0};
    stat.total++;if(passed)stat.correct++;
    perModule.set(item.module,stat);
    if(!passed)failures.push({id:String(item.id||''),module:item.module,
      expectedStatus:item.expectedStatus,actualStatus:actual.status,
      actualSource:actual.sources[0]?.url||null,reason});
  }
  times.sort((a,b)=>a-b);
  const pct=(n,d)=>d?Number((100*n/d).toFixed(1)):null;
  const groundedExpected=capped.length-abstainExpected;
  const minimum=Math.min(300,Math.max(1,Number.isInteger(minimumForScore)?minimumForScore:30));
  return {
    evaluated:capped.length,skippedUnreviewed:cases.length-capped.length,
    correct,falsePositive,missed,wrongSource,wrongPassage,incomplete,
    provisional:includeUnreviewed&&capped.some(c=>c.reviewed!==true),
    metrics:{
      answerAccuracyPercent:pct(correct,capped.length),
      sourceAccuracyPercent:pct(sourceCorrect,groundedExpected),
      answeredPercentOfGroundedExpected:pct(answered-(abstainExpected-abstainCorrect),groundedExpected),
      correctAbstentionPercent:pct(abstainCorrect,abstainExpected),
      latencyMsMedian:times.length?Number(times[Math.floor(times.length/2)].toFixed(2)):null,
      latencyMsP95:times.length?Number(times[Math.min(times.length-1,Math.floor(times.length*0.95))].toFixed(2)):null
    },
    accuracyPercent:!(includeUnreviewed&&capped.some(c=>c.reviewed!==true))&&capped.length>=minimum?Number((100*correct/capped.length).toFixed(1)):null,
    sufficientCases:capped.length>=minimum,
    perModule:[...perModule.values()].sort((a,b)=>a.module.localeCompare(b.module)),
    failures:failures.slice(0,50),
    note:includeUnreviewed?'PROVISIONAL: includes cases NOT yet reviewed by a human; metrics are diagnostic only, never a certified accuracy score.':'Only human-reviewed public-site test cases count. This score is not a certification or guarantee.'
  };
}
