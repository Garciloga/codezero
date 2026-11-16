import {makeSelectorDataset} from './nara-selector-dataset.mjs';
import {buildSelectorVocabulary,selectorVector} from '../../lib/nara/neural-selector.mjs';
import {SEMANTIC_SELECTOR_ENCODING} from '../../lib/nara/selector-semantics.mjs';
export function makeSemanticSelectorDataset(){
 const data=makeSelectorDataset();
 const vocabulary=buildSelectorVocabulary(data.train.map(r=>r.text),2048,{encoding:SEMANTIC_SELECTOR_ENCODING});
 const encode=rows=>rows.map(r=>({...r,vector:selectorVector(r.text,vocabulary)}));
 return {...data,vocabulary,train:encode(data.train),validation:encode(data.validation)};
}
