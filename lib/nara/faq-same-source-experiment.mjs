// Offline experiment only. Never wired into the public answer path.
import {rankFaqPairEvidence,FAQ_PAIR_MIN_SCORE,FAQ_PAIR_MIN_MARGIN} from './faq-pair-ranker.mjs';
import {assessNaraInput} from '../nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from './site-question-scope.mjs';

export function proposeSameSourceFaq(artifact,pages,records,question,previous){
 if(!assessNaraInput(question).allowed||!publicOnlyQuestionSafe(question))return {
  answer:{status:'insufficient_evidence',answer:'No encontré evidencia pública suficiente.',sources:[],generative:false},
  mode:'rejected',reason:'input_boundary'};
 if(previous.mode==='rejected'||previous.answer.status!=='grounded_excerpt'||previous.answer.sources.length!==1)return previous;
 // Rank all eligible sources before checking agreement: filtering to the current
 // source first would conceal a stronger competing source and inflate margins.
 const {ranking}=rankFaqPairEvidence(artifact,pages,records,question);
 const top=ranking[0],second=ranking[1];
 if(!top||top.url!==previous.answer.sources[0].url||top.neuralRankScore<FAQ_PAIR_MIN_SCORE||
  (second&&top.neuralRankScore-second.neuralRankScore<FAQ_PAIR_MIN_MARGIN)||top.answer===previous.answer.answer)return previous;
 return {...previous,answer:{...previous.answer,answer:top.answer,
   engine:'garciloga-same-source-faq-experiment',generative:false},
  mode:'same_source_repair_proposal',reason:'same_public_source_neural_faq_candidate',
  faqIndex:top.faqIndex,pairModelHash:artifact.weightsHash,neuralRankScore:top.neuralRankScore};
}
