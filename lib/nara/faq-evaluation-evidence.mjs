// Labels are used only to evaluate outputs, never to select or construct answers.
export function annotatedFaqEvidence(answer,expectedUrls,faqIndices,records){
 if(answer.status!=='grounded_excerpt')return {kind:'not_grounded',matches:false,requiresReview:false};
 const url=answer.sources[0]?.url;
 if(!expectedUrls.includes(url))return {kind:'wrong_source',matches:false,requiresReview:false};
 if(faqIndices===undefined)return {kind:'no_faq_annotation',matches:null,requiresReview:false};
 const candidates=records.filter(r=>r.url===url&&faqIndices.includes(r.faqIndex));
 if(!candidates.length)throw Error('ANNOTATED_FAQ_MISSING');
 const matches=candidates.some(r=>answer.answer.includes(r.answer));
 return {kind:matches?'annotated_faq_quote':'alternate_excerpt_requires_review',matches,requiresReview:!matches};
}
