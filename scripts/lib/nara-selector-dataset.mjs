import {usageGuides} from '../../lib/public-usage-guides.ts';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {buildSelectorVocabulary,selectorVector} from '../../lib/nara/neural-selector.mjs';
import {hash,publicNeuralCorpus} from './nara-neural-dataset.mjs';
import {allowedNeuralPage} from '../../lib/nara/neural-features.mjs';
export function makeSelectorDataset(){
  const corpus=publicNeuralCorpus(),labels=new Map(corpus.sources.map((s,i)=>[s.url,i]));
  if(!corpus.pages.every(allowedNeuralPage))throw Error('UNSAFE_SELECTOR_PUBLIC_CORPUS');
  const train=[],validation=[];
  for(const guide of usageGuides){
    const label=labels.get('https://garciloga.com/guias/'+guide.slug);
    for(const text of [guide.title,guide.summary])train.push({text,label,group:'public-guide-header'});
    for(const faq of guide.faqs){
      const group=hash(normalizeText(faq.q)),heldout=parseInt(group.slice(0,8),16)%5===0;
      const samples=[faq.q,normalizeText(faq.q).replace(/^(como|donde|que|puedo) /,''),faq.a.slice(0,280),
        ...faq.a.split(/(?<=[.!?])\s+/).filter(s=>s.length>=35&&s.length<=280)];
      for(const text of new Set(samples))(heldout?validation:train).push({text,label,group});
    }
  }
  const trainingTexts=new Set(train.map(r=>normalizeText(r.text)));
  const cleanValidation=validation.filter(r=>!trainingTexts.has(normalizeText(r.text)));
  const vocabulary=buildSelectorVocabulary(train.map(r=>r.text));
  const encode=rows=>rows.map(row=>({...row,vector:selectorVector(row.text,vocabulary)}));
  return {...corpus,vocabulary,train:encode(train),validation:encode(cleanValidation),
    trainQueryHashes:[...trainingTexts].map(hash).sort(),validationQueryHashes:cleanValidation.map(r=>hash(normalizeText(r.text))).sort()};
}
