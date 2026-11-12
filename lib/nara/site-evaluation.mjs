/**
 * Human-verified evaluation of Nara's extractive knowledge engine.
 * No user conversations or private company records are accepted as test data.
 */
import {siteUrl,normalizeText} from './site-brain.mjs';
import {siteAnswerTrained} from './site-retrieval-v2.mjs';

export function evaluateSiteQuestions(pages,cases,{minimumForScore=30}={}){
  if(!Array.isArray(cases))throw Error('INVALID_EVALUATION_SET');
  const approved=cases.filter(item=>item?.reviewed===true&&item?.publicOnly===true&&
    typeof item.question==='string'&&item.question.length>=8&&item.question.length<=280&&
    typeof item.module==='string'&&item.module.length>=2&&item.module.length<=60&&
    (item.expectedStatus==='insufficient_evidence'||
      (item.expectedStatus==='grounded_excerpt'&&typeof item.expectedUrl==='string'&&
        siteUrl(item.expectedUrl)===item.expectedUrl)));
  const capped=approved.slice(0,300);
  let correct=0,falsePositive=0,missed=0,wrongSource=0,wrongPassage=0;
  const perModule=new Map();
  const failures=[];
  for(const item of capped){
    const actual=siteAnswerTrained(pages,item.question);
    let passed=false;
    if(item.expectedStatus==='insufficient_evidence'){
      passed=actual.status==='insufficient_evidence';
      if(!passed)falsePositive++;
    }else if(actual.status!=='grounded_excerpt'){
      missed++;
    }else if(actual.sources[0]?.url!==item.expectedUrl){
      wrongSource++;
    }else if(item.expectedAnswerContains&&
      !normalizeText(actual.answer).includes(normalizeText(item.expectedAnswerContains))){
      wrongPassage++;
    }else passed=true;
    if(passed)correct++;
    const stat=perModule.get(item.module)||{module:item.module,total:0,correct:0};
    stat.total++;if(passed)stat.correct++;
    perModule.set(item.module,stat);
    if(!passed)failures.push({id:String(item.id||''),module:item.module,
      expectedStatus:item.expectedStatus,actualStatus:actual.status,
      actualSource:actual.sources[0]?.url||null});
  }
  const minimum=Math.min(300,Math.max(1,Number.isInteger(minimumForScore)?minimumForScore:30));
  return {
    evaluated:capped.length,skippedUnreviewed:cases.length-capped.length,
    correct,falsePositive,missed,wrongSource,wrongPassage,
    accuracyPercent:capped.length>=minimum?Number((100*correct/capped.length).toFixed(1)):null,
    sufficientCases:capped.length>=minimum,
    perModule:[...perModule.values()].sort((a,b)=>a.module.localeCompare(b.module)),
    failures:failures.slice(0,50),
    note:'Only human-reviewed public-site test cases count. This score is not a certification or guarantee.'
  };
}
