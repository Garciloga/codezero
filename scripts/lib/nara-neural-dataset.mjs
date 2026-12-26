import {createHash} from 'node:crypto';
import {usageGuides,usageGuideText} from '../../lib/public-usage-guides.ts';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {pairFeatures} from '../../lib/nara/neural-features.mjs';
export const hash=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
export function publicNeuralCorpus(){
  const pages=usageGuides.map(g=>({url:'https://garciloga.com/guias/'+g.slug,title:g.title+' · Garciloga',text:usageGuideText(g)}))
    .sort((a,b)=>a.url.localeCompare(b.url));
  const sources=pages.map(p=>({url:p.url,sha256:hash(p)}));
  return {pages,sources,corpusHash:hash(sources)};
}
export function makeNeuralDataset(){
  const {pages,sources,corpusHash}=publicNeuralCorpus();
  const train=[],validation=[],trainQuestions=new Set(),validationQuestions=new Set();
  for(const guide of usageGuides){
    const url='https://garciloga.com/guias/'+guide.slug;
    for(const faq of guide.faqs){
      const canonical=normalizeText(faq.q);
      const heldout=parseInt(hash(canonical).slice(0,8),16)%5===0;
      const variants=[faq.q,canonical.replace(/^(como|donde|que|puedo) /,'')];
      for(const question of new Set(variants)){
        const target=heldout?validation:train;
        (heldout?validationQuestions:trainQuestions).add(normalizeText(question));
        const candidates=pages.map(page=>({url:page.url,features:pairFeatures(question,page)}));
        const positive=candidates.find(p=>p.url===url).features;
        const negatives=candidates.filter(p=>p.url!==url).sort((a,b)=>{
          const rough=x=>x.features[1]+x.features[3]+x.features[5]+x.features[10];
          return rough(b)-rough(a)||a.url.localeCompare(b.url);
        });
        const selected=[...negatives.slice(0,4),...negatives.slice(-2)];
        for(const negative of selected)target.push({positive,negative:negative.features});
      }
    }
  }
  return {train,validation,trainQuestions:[...trainQuestions].sort(),validationQuestions:[...validationQuestions].sort(),sources,corpusHash};
}
