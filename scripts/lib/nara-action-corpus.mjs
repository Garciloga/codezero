// Discovery only. A repeated button label is not an approved equivalent action.
import {hash} from './nara-neural-dataset.mjs';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {allowedNeuralPage} from '../../lib/nara/neural-features.mjs';
import {matchActionReviewClauses} from './nara-action-review.mjs';
export function scanCorpusActions({pages,sources,records},rules){
 const seen=new Set(),groups=new Map();let recordsWithButtons=0;
 if(!Array.isArray(pages)||!Array.isArray(sources)||!Array.isArray(records)||!Array.isArray(rules))throw Error('ACTION_CORPUS_INVALID_INPUT');
 if(pages.length!==sources.length||new Set(pages.map(p=>p.url)).size!==pages.length||new Set(sources.map(s=>s.url)).size!==sources.length)throw Error('ACTION_CORPUS_DUPLICATE_SOURCE');
 for(const page of pages)if(!allowedNeuralPage(page)||hash(page)!==sources.find(s=>s.url===page.url)?.sha256)throw Error('ACTION_CORPUS_SOURCE_CHANGED');
 for(const f of records){
  const key=f.url+':'+f.faqIndex,page=pages.find(p=>p.url===f.url),source=sources.find(s=>s.url===f.url);
  if(seen.has(key)||!Number.isInteger(f.faqIndex)||f.faqIndex<0)throw Error('ACTION_CORPUS_INVALID_RECORD');seen.add(key);
  if(!page||!source||!allowedNeuralPage(page)||hash(page)!==source.sha256||typeof f.question!=='string'||typeof f.answer!=='string')throw Error('ACTION_CORPUS_SOURCE_CHANGED');
  const anchor=page.text.indexOf(f.question+' '+f.answer);
  if(anchor<0)throw Error('ACTION_CORPUS_NONLITERAL_FAQ');
  const start=anchor+f.question.length+1;
  const proof={url:f.url,faqIndex:f.faqIndex,question:f.question,answer:f.answer,pageHash:source.sha256,start,end:start+f.answer.length};
  const buttons=new Map();
  for(const match of f.answer.matchAll(/\bpulsa\s+«([^»]+)»/gi)){
   if(match[1].length>80)continue;
   const name=normalizeText(match[1]);if(name)buttons.set(name,match[1]);
  }
  if(buttons.size)recordsWithButtons++;
  for(const [buttonKey,label] of buttons){
   const group=groups.get(buttonKey)??{buttonKey,labels:new Set(),faqs:[]};
   group.labels.add(label);group.faqs.push(proof);groups.set(buttonKey,group);
  }
 }
 const repeated=[...groups.values()].filter(g=>g.faqs.length>1).sort((a,b)=>a.buttonKey.localeCompare(b.buttonKey)).map(g=>{
  const pairs=[];let withinSourcePairs=0;
  for(let i=0;i<g.faqs.length;i++)for(let j=i+1;j<g.faqs.length;j++){
   const left=g.faqs[i],right=g.faqs[j];
   if(left.url===right.url){withinSourcePairs++;continue;}
   const matching=rules.filter(r=>normalizeText(r.label)===g.buttonKey&&r.urls.includes(left.url)&&r.urls.includes(right.url));
   const candidates=matching.filter(r=>matchActionReviewClauses(left.question,left.answer,right.answer,r)&&matchActionReviewClauses(right.question,right.answer,left.answer,r));
   pairs.push({left,right,ruleIds:candidates.map(r=>r.id),status:candidates.length===1?'scoped_proposal_pending':matching.length?'needs_query_or_context_review':'needs_scoped_rule_and_code',
    ownerApproved:false,independentReview:'pending',automaticTrainingAllowed:false,automaticPublicationAllowed:false});
  }
  return {buttonKey:g.buttonKey,labels:[...g.labels].sort(),occurrences:g.faqs.length,faqs:g.faqs,withinSourcePairs,pairs};
 });
 const pairs=repeated.flatMap(g=>g.pairs);
 return {version:'nara-action-corpus-scan-v1',corpusHash:hash(sources),guides:pages.length,faqsChecked:records.length,
  faqsWithLiteralPressedButton:recordsWithButtons,distinctButtonKeys:groups.size,repeatedButtonKeys:repeated.length,
  crossSourcePairs:pairs.length,withinSourcePairs:repeated.reduce((n,g)=>n+g.withinSourcePairs,0),
  scopedProposals:pairs.filter(p=>p.status==='scoped_proposal_pending').length,
  additionalPairsNeedingEvidence:pairs.filter(p=>p.status!=='scoped_proposal_pending').length,
  groups:repeated,labelChangesApplied:0,trainingPerformed:false,runtimeIntegrated:false,productionApproved:false,
  limitation:'Literal pulsa + quoted-button discovery over the local public corpus. Repeated labels and heuristic matches do not certify equivalence, destinations, deployed freshness or independent approval.'};
}
