/** Offline specialist editorial recovery. Does not change runtime or weights. */
export function mergeAliases(base,special,sha){
 if(base?.id!=='nara-v13-editorial-paraphrases-001'||special?.schema!==1||special.id!=='nara-v16-specialized-aliases-001'||special.candidateBlobSha!==sha||base.candidateBlobSha!==sha||!/^[a-f0-9]{40}$/.test(sha)||!Array.isArray(special.entries)||!Array.isArray(base.entries)||special.entries.length>50)throw Error('INVALID_SPECIALIST_BATCH');
 const entries=[...base.entries,...special.entries];
 if(entries.length>100||new Set(entries.map(e=>e.id)).size!==entries.length)throw Error('DUPLICATE_ALIAS');
 return {...base,entries};
}
export function summarize(bank,before,after){
 if(before.rows.length!==1000||after.rows.length!==1000||before.rows.some((r,i)=>r.id!==after.rows[i].id))throw Error('PARTITION');
 const byId=new Map(bank.cases.map(r=>[r.id,r.categoryId]));
 const categories=bank.categories.map(c=>({id:c.id,name:c.name,before:before.rows.filter(r=>r.after&&byId.get(r.id)===c.id).length,after:after.rows.filter(r=>r.after&&byId.get(r.id)===c.id).length}));
 return {total:1000,before:before.after,after:after.after,added:after.rows.filter((r,i)=>r.after&&!before.rows[i].after).length,lost:after.rows.filter((r,i)=>!r.after&&before.rows[i].after).length,categoriesBefore:categories.filter(c=>c.before>0).length,categoriesAfter:categories.filter(c=>c.after>0).length,categories,negativeTotal:after.negatives.length+after.negativeChecks.length,negativePassed:[...after.negatives,...after.negativeChecks].filter(x=>x.abstained).length,addedIds:after.rows.filter((r,i)=>r.after&&!before.rows[i].after).map(r=>r.id),humanCertified:0,productionApproved:false};
}
