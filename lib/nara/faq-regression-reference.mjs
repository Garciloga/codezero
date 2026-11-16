// Offline comparison only. Preserving an observed answer does not certify its truth.
import {createHash} from 'node:crypto';
import {normalizeText} from './site-brain.mjs';
const digest=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
export function validateFaqReference(reference,{corpusHash}){
 if(reference?.version!=='nara-audience-reference-v1'||reference.corpusHash!==corpusHash||
    !/^[a-f0-9]{64}$/.test(reference.primaryWeightsHash)||!/^[a-f0-9]{64}$/.test(reference.supplementalWeightsHash)||
    !reference.cases||Array.isArray(reference.cases)||!Object.keys(reference.cases).length||Object.keys(reference.cases).some(key=>!/^[a-f0-9]{64}$/.test(key))||Object.values(reference.cases).some(row=>!['grounded_excerpt','insufficient_evidence'].includes(row.status)||
      !/^[a-f0-9]{64}$/.test(row.answerHash)||!/^[a-f0-9]{64}$/.test(row.sourcesHash)))throw Error('INVALID_FROZEN_FAQ_REFERENCE');
}
export function compareFrozenFaqAnswer(reference,question,answer){
 const row=reference.cases[digest(normalizeText(question))];
 if(!row)return {known:false,protected:false,changed:false};
 const protectedAnswer=row.status==='grounded_excerpt';
 return {known:true,protected:protectedAnswer,changed:protectedAnswer&&
   (answer.status!==row.status||digest(answer.answer)!==row.answerHash||digest(answer.sources)!==row.sourcesHash)};
}
