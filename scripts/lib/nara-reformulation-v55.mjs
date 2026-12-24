/** V55 offline bounded documented reformulation; preserves prior classification. */
export function createReformulationV55({composer,manifest,candidateSha,gate,assessInput,publicOnly,guardMismatch}){
 const fail=()=>{throw Error("V55_INVALID_REFORMULATION")};
 if(composer?.id!=="garciloga-evidence-composer-v11"||manifest?.schema!==1||manifest.source!=="read_only_supabase_public_nara_site_pages"||manifest.candidateBlobSha!==candidateSha||!/^[a-f0-9]{40}$/.test(candidateSha)||!Array.isArray(composer.guides)||!Array.isArray(manifest.rows)||[gate,assessInput,publicOnly,guardMismatch].some(f=>typeof f!=="function"))fail();
 const norm=q=>q.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[¿?¡!.,]/g," ").replace(/\s+/g," ").trim();
 const templates=[
 ["qr_location","reglas-de-asistencia-qr-ubicacion-wifi",0,"¿Cómo exijo QR y ubicación para checar entrada?",/^(?:como|donde) (?:configuro|exijo|activo|establezco|requiero|configurar) (?:el |la )?(?:qr y (?:la )?ubicacion|ubicacion y (?:el )?qr)(?: para (?:checar|registrar) (?:la )?entrada)?$/],
 ["import_branch_department","importar-invitaciones-masivas",4,"¿Cómo asigno sucursal y departamento a las personas que importo?",/^(?:como|donde) (?:asigno|selecciono|configuro|asignar) (?:la |el )?(?:sucursal y (?:el )?departamento|departamento y (?:la )?sucursal)(?: (?:en la importacion|al importar personal|a las personas que importo))?$/],
 ["absence_request","pedir-vacaciones",2,"¿Dónde pido días libres o un permiso?",/^(?:como|donde) (?:pido|solicito|tramito|solicitar) (?:dias libres|vacaciones) (?:y|o) (?:un |los )?permisos?$/],
 ["permission_balance","politicas-time-off",6,"¿Puedo configurar permisos con o sin saldo?",/^(?:como|donde|puedo) (?:configuro|configurar|creo|establezco) permisos con o sin saldo$/]
 ];
 const seen=new Set();for(const [id,slug,ix,question] of templates){const g=composer.guides.find(g=>g.slug===slug),r=manifest.rows.find(r=>r.slug===slug);if(seen.has(id)||g?.url!=="https://garciloga.com/guias/"+slug||g.faqs?.[ix]?.question!==question||!/^[a-f0-9]{40}$/.test(g.source?.blobSha??"")||!r?.matched_indices?.includes(ix))fail();seen.add(id);}
 const safe=r=>r?.id==="nara-linguistic-gate-v54"&&["held","clarify","single_review","multi_review"].includes(r.status)&&r.answer===null&&r.productionApproved===false&&r.requiresIndependentReview===true&&r.requiresLiveSourceCheck===true&&r.neuralUsed===false&&r.automaticLearning===false&&r.automaticPromotion===false&&Array.isArray(r.actions)&&!r.actions.length&&Array.isArray(r.sources)&&!r.sources.length;
 return q=>{
  if(typeof q!=="string"||!q.trim()||q.length>280)fail();
  const finish=(status,reason,proposal=null)=>({id:"nara-reformulation-v55",schema:1,status,reason,proposal,answer:null,sources:[],actions:[],productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,neuralUsed:false,automaticLearning:false,automaticPromotion:false,subjectiveConsciousness:"not_demonstrated"});
  if(!assessInput(q).allowed)return finish("held","input_guard");
  const b=gate(q);if(!safe(b))fail();
  // Admitted questions may also be matched to their documented wording; the status never changes.
  if(!["clarify","single_review"].includes(b.status))return finish(b.status,"prior_status_preserved");
  if(!publicOnly(q))return finish(b.status,"prior_guard_preserved");
  const matches=templates.filter(x=>x[4].test(norm(q)));
  if(matches.length!==1)return finish(b.status,b.status==="clarify"?"no_unique_documented_reformulation":"prior_status_preserved");
  const [id,slug,faqIndex,question]=matches[0];
  if(!assessInput(question).allowed||!publicOnly(question)||guardMismatch(q,"https://garciloga.com/guias/"+slug)!==null||guardMismatch(question,"https://garciloga.com/guias/"+slug)!==null)return finish(b.status,"target_guard_preserved");
  return finish(b.status,"documented_reformulation_requires_confirmation",{id,slug,faqIndex,question,confirmationRequired:true,automaticallyExecuted:false});
 };
}
