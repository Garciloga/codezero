/** V34 historical documentary environment; not live product inventory or tenant state. */
export const ENVIRONMENT_GROUPS={
  "workforce": [
    "modulos-de-la-empresa",
    "invitar-personas",
    "importar-invitaciones-masivas",
    "cupo-de-licencias",
    "bajas-masivas-de-licencias",
    "personal-sin-correo",
    "recontratar-exempleados",
    "rotacion-de-personal",
    "roles-y-permisos",
    "organizacion-gratuita",
    "transferencias-de-personal",
    "offboarding-checklist",
    "onboarding-primeros-pasos",
    "plan-de-90-dias"
  ],
  "attendance": [
    "reglas-de-asistencia-qr-ubicacion-wifi",
    "configurar-asistencia-y-horas-extra",
    "presencia-multicentro",
    "registrar-asistencia",
    "corregir-asistencia",
    "solicitar-horas-extra",
    "firmar-horas-periodo",
    "modo-sin-conexion",
    "turnos-rotativos",
    "asistencia-del-equipo",
    "horas-extra-y-correcciones-del-equipo"
  ],
  "time_off": [
    "politicas-time-off",
    "calendarios-festivos",
    "pedir-vacaciones",
    "aprobar-ausencias-del-equipo"
  ],
  "documents": [
    "administrar-contratos-laborales",
    "mis-documentos",
    "firmar-documentos",
    "comprobantes-de-firma",
    "carpetas-y-documentos-del-equipo"
  ],
  "platform_support": [
    "experiencia-pocket-o-clasico",
    "editar-perfil",
    "recuperar-contrasena",
    "notificaciones-y-avisos",
    "instalar-app-android",
    "preguntarle-a-nara",
    "contactar-soporte",
    "darse-de-baja-de-correos",
    "panel-principal",
    "centro-de-recursos",
    "usar-garciloga-pocket",
    "navegar-en-el-celular",
    "privacidad-y-exportacion-de-datos",
    "privacidad-y-seguridad"
  ],
  "business": [
    "facturacion-y-planes",
    "tablero-ejecutivo-bi",
    "seguimiento-de-prospectos-por-correo",
    "analitica-orbit",
    "opinion-trimestral",
    "one-on-one"
  ],
  "development": [
    "ruta-por-puesto",
    "lecciones-examenes-proyectos",
    "misiones-internas",
    "practica-guiada",
    "diagnostico-punto-de-partida",
    "certificados-de-programa",
    "diplomas-de-bloque",
    "portafolio-publico",
    "pasaporte-profesional",
    "mentorias",
    "comunidad",
    "casos-semanales",
    "project-proof",
    "liderazgo-y-procesos",
    "complemento-tecnico",
    "suite-de-desarrollo",
    "dashboard-ruta-de-aprendizaje"
  ],
  "career_talent": [
    "simulaciones-compartidas-prisma",
    "decisiones-profesionales-faro",
    "simulador-prisma",
    "kit-de-empleabilidad",
    "radar-profesional",
    "garciloga-talent-candidato",
    "garciloga-talent-empresas"
  ]
};
export function createEnvironmentModel(a,manifest,model,simulate,groups,provenance){
 const fail=()=>{throw Error("V34_INVALID_ENVIRONMENT")},plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 if(a?.id!=="garciloga-evidence-composer-v11"||manifest?.source!=="read_only_supabase_public_nara_site_pages"||manifest.schema!==1||manifest.candidateBlobSha!==provenance?.composer||model?.id!=="nara-causal-preview-v21"||model.scope!=="offline_editorial_hypotheses"||model.candidateSha!==provenance?.composer||model.productionApproved!==false||!Array.isArray(model.actions)||model.actions.length||!Array.isArray(model.inputs)||!Array.isArray(model.edges)||!Array.isArray(a.guides)||!Array.isArray(manifest.rows)||!plain(groups)||typeof simulate!=="function"||!["composer","index","reasoning"].every(k=>/^[a-f0-9]{40}$/.test(provenance?.[k]??"")))fail();
 const guideMap=new Map(),rowMap=new Map(manifest.rows.map(r=>[r.slug,r])),groupMap=new Map(),membership=new Map();
 if(rowMap.size!==manifest.rows.length||rowMap.size!==a.guides.length)fail();
 for(const [group,slugs] of Object.entries(groups)){
  if(!/^[a-z_]+$/.test(group)||!Array.isArray(slugs)||!slugs.length)fail();
  for(const slug of slugs){if(membership.has(slug))fail();membership.set(slug,group);}
  groupMap.set(group,[...slugs].sort());
 }
 for(const g of a.guides){
  const row=rowMap.get(g.slug),ix=row?.matched_indices;
  if(guideMap.has(g.slug)||!membership.has(g.slug)||g.url!=="https://garciloga.com/guias/"+g.slug||typeof g.title!=="string"||typeof g.audience!=="string"||!Array.isArray(g.faqs)||!Array.isArray(ix)||Number(row.total)!==g.faqs.length||Number(row.exact_pairs)!==ix.length||new Set(ix).size!==ix.length||!ix.every(i=>Number.isInteger(i)&&i>=0&&i<g.faqs.length)||!/^[a-f0-9]{40}$/.test(g.source?.blobSha??""))fail();
  guideMap.set(g.slug,{slug:g.slug,title:g.title,audience:g.audience,group:membership.get(g.slug),url:g.url,sourceBlobSha:g.source.blobSha,faqTotal:g.faqs.length,matched:ix.length,documentaryState:ix.length===g.faqs.length?"historical_full_index_match":ix.length?"historical_partial_index_match":"historical_no_index_match",operationalState:"unknown_not_observed"});
 }
 if(membership.size!==guideMap.size)fail();
 const inputs=new Set(model.inputs),seen=new Set(inputs),effects=new Map(),ruleIds=new Set(),relations=[];
 if(inputs.size!==model.inputs.length)fail();
 for(const e of model.edges){
  const g=guideMap.get(e.evidence?.slug),row=rowMap.get(e.evidence?.slug);
  if(!g||e.evidence.url!==g.url||e.evidence.blobSha!==g.sourceBlobSha||!row.matched_indices.includes(e.evidence.faqIndex)||ruleIds.has(e.id)||seen.has(e.then)||!plain(e.when)||!Object.keys(e.when).length||!Object.entries(e.when).every(([k,v])=>seen.has(k)&&typeof v==="boolean"&&(inputs.has(k)||v===true)))fail();
  const r={rule:e.id,effect:e.then,conditions:{...e.when},guide:g.slug,group:g.group,source:g.url,classification:"historical_editorial_rule_not_system_integration"};
  relations.push(r);effects.set(e.then,r);seen.add(e.then);ruleIds.add(e.id);
 }
 const links=[];
 for(let j=0;j<relations.length;j++)for(let k=j+1;k<relations.length;k++){
  const x=relations[j],y=relations[k],shared=Object.keys(x.conditions).filter(z=>inputs.has(z)&&Object.hasOwn(y.conditions,z));
  if(shared.length)links.push({from:x.rule,to:y.rule,kind:"shared_declared_input",keys:shared});
  if(Object.hasOwn(y.conditions,x.effect))links.push({from:x.rule,to:y.rule,kind:"documented_inference_chain",keys:[x.effect]});
 }
 const clone=x=>JSON.parse(JSON.stringify(x)),envelope=(kind,status,result)=>({id:"nara-environment-v34",schema:1,kind,status,result:clone(result),scope:"historical_documentary_environment",operationalState:"unknown_not_observed",tenantStateKnown:false,permissionDecision:null,productionApproved:false,actions:[],requiresIndependentReview:true,requiresLiveSourceCheck:true});
 return function inspect(request){
  if(!plain(request)||typeof request.kind!=="string")fail();
  if(request.kind==="overview"&&Object.keys(request).length===1){
   const guides=[...guideMap.values()];
   return envelope("overview","historical_catalog",{groupCount:groupMap.size,guideCount:guides.length,faqTotal:guides.reduce((n,g)=>n+g.faqTotal,0),matched:guides.reduce((n,g)=>n+g.matched,0),groups:[...groupMap].map(([id,slugs])=>({id,guideCount:slugs.length})),ruleCount:relations.length,linkCount:links.length,identitySeparateFromEnvironment:true,groupsAreEditorialNotProductInventory:true,provenance:{...provenance}});
  }
  if(request.kind==="group"&&Object.keys(request).length===2&&typeof request.id==="string")return groupMap.has(request.id)?envelope("group","historical_catalog",{id:request.id,guides:groupMap.get(request.id).map(k=>guideMap.get(k))}):envelope("group","unknown_group",null);
  if(request.kind==="guide"&&Object.keys(request).length===2&&typeof request.id==="string")return guideMap.has(request.id)?envelope("guide","historical_catalog",guideMap.get(request.id)):envelope("guide","unknown_guide",null);
  if(request.kind==="relations"&&Object.keys(request).length===1)return envelope("relations","historical_rule_graph",{rules:relations,links});
  if(request.kind==="scenario"&&Object.keys(request).length===2&&plain(request.assumptions)&&Object.entries(request.assumptions).every(([k,v])=>inputs.has(k)&&typeof v==="boolean")){
   const r=simulate(model,{...request.assumptions});
   if(r?.productionApproved!==false||r.permissionDecision!==null||r.requiresIndependentReview!==true||r.requiresLiveSourceCheck!==true||!Array.isArray(r.actions)||r.actions.length||!Array.isArray(r.conclusions)||r.conclusions.some(c=>!effects.has(c.effect)||c.rule!==effects.get(c.effect).rule||c.classification!=="conditional_editorial_inference_not_live_fact"))fail();
   return envelope("scenario","hypothetical_only",{inputs:model.inputs.map(key=>({key,state:Object.hasOwn(request.assumptions,key)?"declared_hypothesis":"unknown",value:Object.hasOwn(request.assumptions,key)?request.assumptions[key]:null})),effects:r.conclusions.map(c=>({effect:c.effect,rule:c.rule,source:effects.get(c.effect).source,state:"conditional_inference_not_observed"}))});
  }
  fail();
 };
}
