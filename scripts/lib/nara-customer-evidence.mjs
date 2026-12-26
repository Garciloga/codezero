/**
 * Source-integrity audit for candidate answers. This validates ONLY whether
 * excerpts are verbatim from the stated public guide; relevance/correctness
 * requires separate human review. Independent of production retrieval.
 */
export const REVIEW_LABELS=Object.freeze([
 'correct_with_public_evidence','incorrect_or_misleading','wrong_source',
 'unanswered_with_available_evidence','unsupported_feature','needs_follow_up'
]);

const clean=x=>String(x??'').replace(/\s+/gu,' ').trim();
const nonempty=x=>typeof x==='string'&&x.length>0;

export function auditVerbatim(answer,pages){
 if(answer?.status!=='grounded_excerpt')return {status:'not_applicable',checked:0,missing:[]};
 const byUrl=new Map(pages.map(p=>[p.url,p]));
 const sources=answer.sources??[];
 if(!sources.length)return {status:'missing_citation',checked:0,missing:['NO_SOURCE']};
 const cited=new Set(sources.map(s=>s.url));
 if([...cited].some(url=>!byUrl.has(url)))return {status:'untrusted_source',checked:0,missing:[...cited].filter(url=>!byUrl.has(url))};
 let pieces=[];
 if(Array.isArray(answer.segments)&&answer.segments.length){
  pieces=answer.segments.map(s=>({url:s.url,text:s.text}));
 }else{
  const notice=typeof answer.notice==='string'?answer.notice:'';
  let excerpt=String(answer.answer??'');
  if(notice&&excerpt.startsWith(notice))excerpt=excerpt.slice(notice.length).trim();
  pieces=[{url:null,text:excerpt}];
 }
 const missing=[];
 for(const piece of pieces){
  if(!nonempty(piece.text)){missing.push('EMPTY_EXCERPT');continue;}
  const allowed=piece.url?[piece.url]:[...cited];
  if(piece.url&&!cited.has(piece.url)){missing.push('UNCITED_SEGMENT:'+piece.url);continue;}
  const exact=allowed.some(url=>clean(byUrl.get(url)?.text).includes(clean(piece.text)));
  if(!exact)missing.push('NOT_VERBATIM:'+(piece.url??'ANY_CITED'));
 }
 return {status:missing.length?'excerpt_not_found':'verbatim_source_match',
  checked:pieces.length,missing};
}

export function reviewRisk(question,categoryId){
 const q=String(question).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const flags=[];
 if([46,47,48].includes(categoryId)||/\b(?:privacidad|datos personales|seguridad|permisos|acceso)\b/.test(q))flags.push('privacy_security');
 if([47,48].includes(categoryId)||/\b(?:precio|pago|pagar|costo|factura|suscripcion)\b/.test(q))flags.push('commercial_facts');
 if([15,18,20,23,24,25,26,27,28,29].includes(categoryId)||/\b(?:ley|imss|obligatorio|cumplimiento)\b/.test(q))flags.push('employment_policy');
 if([35,36,37,38,39,45].includes(categoryId))flags.push('external_or_sales');
 if(categoryId===40)flags.push('ai_capabilities');
 return flags;
}

export function reviewPriority(row){
 if(row.auditStatus==='excerpt_not_found'||row.auditStatus==='missing_citation'||row.auditStatus==='untrusted_source')return 0;
 if(row.riskFlags.length)return 1;
 if(row.retrievalStatus!=='grounded_excerpt')return 2;
 return 3;
}

export function makeReviewRecord(caseRow,answer,pages){
 const audit=auditVerbatim(answer,pages);
 const sourceUrl=answer.sources?.[0]?.url??null;
 const riskFlags=reviewRisk(caseRow.question,caseRow.categoryId);
 const row={
  id:caseRow.id,categoryId:caseRow.categoryId,question:caseRow.question,
  retrievalStatus:answer.status,sourceUrl,sourceIntegrity:audit.status,
  auditStatus:audit.status,riskFlags,reviewPriority:0,
  candidateExcerpt:answer.status==='grounded_excerpt'?String(answer.answer??'').slice(0,1400):null,
  humanAnswerLabel:null,humanSourceLabel:null,reviewed:false
 };
 row.reviewPriority=reviewPriority(row);
 return row;
}

const csvCell=value=>{
 const t=Array.isArray(value)?value.join('|'):value==null?'':String(value);
 // Safe for spreadsheet viewers: no formula evaluation from arbitrary text.
 const escaped=/^[=+\-@]/.test(t)?"'"+t:t;
 return '"'+escaped.replace(/"/g,'""')+'"';
};
export function reviewCsv(rows){
 const fields=['id','categoryId','question','retrievalStatus','sourceUrl','sourceIntegrity',
  'reviewPriority','riskFlags','routeRuleId','candidateExcerpt','humanAnswerLabel','humanSourceLabel','reviewed'];
 return [fields.join(','),...rows.map(r=>fields.map(k=>csvCell(r[k])).join(','))].join('\n')+'\n';
}
