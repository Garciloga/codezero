/** V47 rank fusion restricted to matched lexical evidence; not factual answer authorization. */
export function createSourceSelector({composer,manifest,candidateSha,preview,suggest,guardMismatch}){
 const fail=()=>{throw Error("V47_INVALID_SOURCE_SELECTION")};
 if(composer?.id!=="garciloga-evidence-composer-v11"||manifest?.schema!==1||manifest.source!=="read_only_supabase_public_nara_site_pages"||manifest.candidateBlobSha!==candidateSha||!/^[a-f0-9]{40}$/.test(candidateSha)||!Array.isArray(composer.guides)||!Array.isArray(manifest.rows)||[preview,suggest,guardMismatch].some(x=>typeof x!=="function"))fail();
 const guides=new Map(composer.guides.map(g=>[g.slug,g])),matched=new Map();
 if(guides.size!==composer.guides.length||guides.size!==manifest.rows.length)fail();
 for(const r of manifest.rows){const g=guides.get(r.slug);if(!g||matched.has(r.slug)||g.url!=="https://garciloga.com/guias/"+g.slug||!/^[a-f0-9]{40}$/.test(g.source?.blobSha??"")||!Array.isArray(g.faqs)||Number(r.total)!==g.faqs.length||!Array.isArray(r.matched_indices)||Number(r.exact_pairs)!==r.matched_indices.length||new Set(r.matched_indices).size!==r.matched_indices.length||!r.matched_indices.every(i=>Number.isInteger(i)&&i>=0&&i<g.faqs.length))fail();matched.set(r.slug,new Set(r.matched_indices));}
 const safe=r=>r?.productionApproved===false&&r.requiresLiveSourceCheck===true&&r.neuralUsed===false&&Array.isArray(r.actions)&&r.actions.length===0;
 return function select(q){
  if(typeof q!=="string"||!q.trim()||q.length>280)fail();
  const b=preview(q),v=suggest(q);
  if(!safe(b)||!safe(v)||v.id!=="nara-documentary-hints-v46"||v.answer!==null||!Array.isArray(v.sources)||v.sources.length||!Array.isArray(v.hints)||v.hints.length>3||!Array.isArray(v.baseline)||!Array.isArray(b.internalHints))fail();
  const finish=(status,candidates=[],agreement="none",divergence=false)=>({id:"nara-source-selection-v47",schema:1,status,candidates,agreement,rankingDivergence:divergence,semanticContradictionEstablished:false,answer:null,sources:[],actions:[],neuralUsed:false,productionApproved:false,requiresLiveSourceCheck:true,requiresIndependentReview:true,subjectiveConsciousness:"not_demonstrated"});
  if(b.status!=="insufficient_evidence"||b.reason!=="unverified_intent"||b.answer!==null){if(v.hints.length)fail();return finish("existing_route_preserved");}
  const base=b.internalHints.slice(0,3).map(x=>x.slug);
  if(JSON.stringify(v.baseline)!==JSON.stringify(b.internalHints.map(x=>x.slug))||new Set(base).size!==base.length||new Set(v.hints.map(x=>x.slug)).size!==v.hints.length)fail();
  for(const slug of base){const g=guides.get(slug);if(!g||!matched.get(slug)?.size||guardMismatch(q,g.url)!==null)fail();}
  for(const x of v.hints){const g=guides.get(x.slug);if(!g||!matched.get(x.slug)?.has(x.faqIndex)||x.kind!=="internal_candidate_not_answer"||!Number.isFinite(x.score)||x.score<0.35||x.score>1||guardMismatch(q,g.url)!==null)fail();}
  if(!v.hints.length)return finish("hold_no_lexical_support");
  const ranked=v.hints.map((x,i)=>{const j=base.indexOf(x.slug);return {slug:x.slug,faqIndex:x.faqIndex,lexicalRank:i+1,baselineRank:j<0?null:j+1,agreement:j>=0?"both":"lexical_only",rankScore:Math.round((2/(i+1)+(j>=0?1/(j+1):0))*1000)/1000,kind:"internal_review_candidate_not_answer"};}).sort((a,b)=>b.rankScore-a.rankScore||a.slug.localeCompare(b.slug));
  const overlap=ranked.filter(x=>x.agreement==="both").length,divergence=base.length>0&&base[0]!==v.hints[0].slug;
  return finish(overlap?"ranked_review_candidates":"hold_for_single_method_review",ranked,overlap?"partial_or_full":"single_method",divergence);
 };
}
