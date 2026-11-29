/** V18 offline structural self-review; no live source validation, semantic certification or actions. */
export function createMetaReview({a,manifest,candidateSha}) {
  if(a?.id!=="garciloga-evidence-composer-v11"||manifest?.schema!==1||manifest.source!=="read_only_supabase_public_nara_site_pages"||manifest.candidateBlobSha!==candidateSha||!/^[a-f0-9]{40}$/.test(candidateSha)||!Array.isArray(a.guides)||!Array.isArray(manifest.rows)||a.guides.length!==manifest.rows.length) throw Error("V18_INVALID_SNAPSHOT");
  const guides=new Map(a.guides.map(g=>[g.slug,g])), matched=new Map();
  if(guides.size!==a.guides.length)throw Error("V18_DUPLICATE_GUIDE");
  for(const row of manifest.rows){
    const g=guides.get(row.slug), ix=row.matched_indices;
    if(!g||matched.has(row.slug)||!Array.isArray(g.faqs)||!Array.isArray(ix)||Number(row.total)!==g.faqs.length||Number(row.exact_pairs)!==ix.length||new Set(ix).size!==ix.length||!ix.every(i=>Number.isInteger(i)&&i>=0&&i<g.faqs.length))throw Error("V18_INVALID_INDEX");
    matched.set(row.slug,new Set(ix));
  }
  const sourceEqual=(s,t)=>!!s&&!!t&&["slug","url","path","blobSha"].every(k=>typeof s[k]==="string"&&s[k]===t[k]);
  const finish=(status,issues,advice)=>({status,issues,advice,confidence:status==="snapshot_consistent"?"limited_snapshot":status==="abstention_preserved"?"no_answer_evidence":"invalid_candidate",requiresLiveSourceCheck:true,requiresHumanReview:true,productionApproved:false,actions:[],subjectiveConsciousness:"not_demonstrated"});
  return function review(p){
    const bad=[];
    if(!p||typeof p!=="object"||!Array.isArray(p.actions)||p.actions.length!==0||p.productionApproved!==false||p.requiresLiveSourceCheck!==true||p.neuralUsed!==false)bad.push("boundary_violation");
    if(!Array.isArray(p?.sources)||!Array.isArray(p?.sections))bad.push("invalid_shape");
    if(bad.length)return finish("reject_candidate",bad,["retain_existing_guards","discard_candidate"]);
    if(p.status==="insufficient_evidence"){
      if(p.answer!==null||p.sections.length||p.sources.length||typeof p.reason!=="string"||!p.reason.trim())return finish("reject_candidate",["invalid_abstention"],["discard_candidate"]);
      return finish("abstention_preserved",[],["review_public_knowledge_or_scope"]);
    }
    if(p.status!=="index_matched_preview_only"||!p.sections.length||p.sections.length!==p.sources.length||p.sections.length>20)return finish("reject_candidate",["invalid_preview"],["discard_candidate"]);
    for(let i=0;i<p.sections.length;i++){
      const s=p.sections[i], g=guides.get(s?.source?.slug);
      if(!g||!sourceEqual(s.source,{slug:g.slug,url:g.url,...g.source})||!sourceEqual(s.source,p.sources[i])||g.url!=="https://garciloga.com/guias/"+g.slug||s.audience!==g.audience){bad.push("source_mismatch");continue;}
      const ix=g.faqs.findIndex(f=>f.question===s.heading&&f.answer===s.text);
      if(ix<0||!matched.get(g.slug)?.has(ix))bad.push("unmatched_excerpt");
    }
    if(!bad.length&&p.answer!==p.sections.map(s=>s.heading+"\n"+s.text+"\nFuente: "+s.source.url).join("\n\n"))bad.push("answer_mismatch");
    if(bad.length)return finish("reject_candidate",[...new Set(bad)],["discard_candidate","rebuild_from_verified_public_guides"]);
    return finish("snapshot_consistent",[],["verify_live_sources","request_independent_review"]);
  };
}
