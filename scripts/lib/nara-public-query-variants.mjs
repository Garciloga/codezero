// Conservative synthetic wording only; preserves the entire public question.
// No answer annotations, synonyms, names or customer input are consulted.
import {assessNaraInput} from '../../lib/nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from '../../lib/nara/site-question-scope.mjs';
export const QUERY_VARIANT_RECIPE='public-faq-courtesy-v1';
export function publicQuestionVariants(question){
 if(typeof question!=='string'||question.length<5||question.length>600||
  !assessNaraInput(question).allowed||!publicOnlyQuestionSafe(question))return [];
 return ['Hola, '+question,'Necesito ayuda: '+question,'Por favor, '+question,question+' Gracias.']
  .filter(q=>assessNaraInput(q).allowed&&publicOnlyQuestionSafe(q));
}
