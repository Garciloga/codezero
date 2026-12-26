/** Minimal already-authorized map projection, never the private PRISMA event journal. */
export type ConsentedDecisionSnapshot={
  source:'synthetic_preview_v1'|'authorized_corporate_map_v1'|'authorized_individual_season_map_v1';
  realNodes:readonly {id:string;sequence:number;month:string;title:string;choice:string}[];
  realEdges:readonly {from:string;to:string;kind:'chosen'|'chronological'|'observed_cause'}[];
};

/**
 * Provenance, not causal inference. The only "causes" shown are existing
 * PRISMA replay engine's observed carry links on an explicitly shared attempt.
 * Learning plan goals and reviewed evidence are related to COMPETENCY KEYS,
 * never automatically interpreted as workplace results or job suitability.
 */
export const PROVENANCE_COMPETENCIES={
  communication:'Comunicación con el cliente',diagnosis:'Descubrimiento y diagnóstico',
  data:'Datos y métricas',prioritization:'Priorización y carga',
  documentation:'Documentación y sistemas',deescalation:'Objeciones y desescalamiento',
  negotiation:'Negociación y criterio comercial',planning:'Planeación, riesgos y seguimiento',
  technical:'Conocimiento técnico y de producto',collaboration:'Colaboración y traspasos',
} as const;
export type ProvenanceCompetency=keyof typeof PROVENANCE_COMPETENCIES;
export type ProvenanceEvidence={
  id:string;observed_at:string;review_source:string;kind:string;
  critical_errors:unknown;competency_scores:unknown;
};
export type ProvenancePlan={
  id:string;created_at:string;due_at:string|null;state:string;goals:unknown;
};
export type ProvenanceKind='plan'|'skill'|'review'|'prisma'|'operation'|'outcome';
export type ProvenanceNode={
  id:string;kind:ProvenanceKind;title:string;detail:string;date:string|null;
  source:'learning_development_plans'|'learning_evidence_history'|'competency_catalog'|'prisma_consented_attempt'|'suite_growth_checkins'|'suite_one_on_ones'|'suite_enterprise_projects'|'suite_enterprise_project_events'|'mentoring_pairs'|'suite_mentoring_sessions'|'suite_training_campaigns'|'suite_training_campaign_results';
};
export type ProvenanceLinkKind='declared_goal'|'reviewed_competency'|'prisma_sequence'|'prisma_carry'|'prisma_chronology'|'plan_checkin'|'project_event'|'mentoring_session'|'campaign_delivery';
export type ProvenanceLink={from:string;to:string;kind:ProvenanceLinkKind};
export type ProvenanceAtlas={
  nodes:ProvenanceNode[];links:ProvenanceLink[];
  sources:{plans:'ready'|'unavailable';evidence:'ready'|'unavailable';prisma:'available'|'not_shared'|'disabled'|'unavailable'};
  asOf:string;
  truncated:{plans:boolean;evidence:boolean;prisma:boolean;operations?:boolean;continuity?:boolean};
  operational?:{checkins:'ready'|'unavailable';meetings:'ready'|'unavailable';projects:'ready'|'unavailable';projectEvents:'ready'|'unavailable'};
  continuity?:{mentoring:'ready'|'unavailable'|'restricted';mentoringSessions:'ready'|'unavailable'|'restricted';campaigns:'ready'|'unavailable'|'restricted';campaignResults:'ready'|'unavailable'|'restricted'};
  naraHints?:{id:string;title:string;detail:string;nodeId:string;route:'plans'|'mentoring-sessions'|'training-campaigns'|'enterprise-projects'}[];
  verifiedOutcomes?:number;
};
const skill=(key:string):key is ProvenanceCompetency=>Object.hasOwn(PROVENANCE_COMPETENCIES,key);
const kinds=new Set(['exercise','deliverable','project','capstone']);
const validDate=(value:unknown,asOf:number):value is string=>
  typeof value==='string'&&Number.isFinite(Date.parse(value))&&Date.parse(value)<=asOf;
const labels:{[key:string]:string}={
  exercise:'Ejercicio',deliverable:'Entregable',project:'Proyecto',capstone:'Evaluación integradora',
};
const MAX_PLANS=10,MAX_REVIEWS=18,MAX_DECISIONS=22;
function goalKeys(raw:unknown):{key:ProvenanceCompetency;target:number|null}[]{
  if(!Array.isArray(raw))return [];
  const seen=new Set<string>();
  return raw.flatMap(item=>{
    if(!item||typeof item!=='object'||Array.isArray(item))return [];
    const key=(item as {key?:unknown}).key;
    if(typeof key!=='string'||!skill(key)||seen.has(key))return [];
    seen.add(key);
    const target=(item as {target?:unknown}).target;
    return [{key,target:Number.isInteger(target)&&Number(target)>=1&&Number(target)<=4?Number(target):null}];
  }).slice(0,10);
}
export function buildProvenanceAtlas(input:{
  plans:readonly ProvenancePlan[]|null;evidence:readonly ProvenanceEvidence[]|null;
  prisma:ConsentedDecisionSnapshot|null;prismaStatus:ProvenanceAtlas['sources']['prisma'];
  asOf:string;
}):ProvenanceAtlas{
  const asOfMs=Date.parse(input.asOf);
  if(!Number.isFinite(asOfMs))throw Error('ATLAS_INVALID_CUTOFF');
  const nodes:ProvenanceNode[]=[],links:ProvenanceLink[]=[];
  const usedSkills=new Set<ProvenanceCompetency>();
  const allPlans=(input.plans??[]).filter(p=>p&&typeof p.id==='string'&&
    validDate(p.created_at,asOfMs)).sort((a,b)=>b.created_at.localeCompare(a.created_at)||a.id.localeCompare(b.id));
  const allReviews=(input.evidence??[]).filter(e=>
    e&&typeof e.id==='string'&&validDate(e.observed_at,asOfMs)&&
    ['manager','admin'].includes(e.review_source)&&Array.isArray(e.critical_errors)&&e.critical_errors.length===0&&
    kinds.has(e.kind)&&e.competency_scores&&typeof e.competency_scores==='object'&&!Array.isArray(e.competency_scores)&&
    Object.entries(e.competency_scores).some(([k,v])=>skill(k)&&Number.isInteger(v)&&Number(v)>=0&&Number(v)<=4)
  ).sort((a,b)=>b.observed_at.localeCompare(a.observed_at)||a.id.localeCompare(b.id));
  const seenPlans=new Set<string>(),seenReviews=new Set<string>();
  for(const p of allPlans){
    if(seenPlans.size===MAX_PLANS)break;
    if(seenPlans.has(p.id))continue;
    seenPlans.add(p.id);
    const goals=goalKeys(p.goals);
    if(!goals.length)continue;
    const id='plan:'+p.id;
    nodes.push({id,kind:'plan',title:'Plan formativo '+seenPlans.size,
      detail:'Estado registrado: '+(typeof p.state==='string'&&p.state.length<=40?p.state:'Sin estado')+' · '+goals.length+' metas',
      date:p.created_at,source:'learning_development_plans'});
    for(const goal of goals){
      usedSkills.add(goal.key);
      links.push({from:id,to:'skill:'+goal.key,kind:'declared_goal'});
    }
  }
  for(const e of allReviews){
    if(seenReviews.size===MAX_REVIEWS)break;
    if(seenReviews.has(e.id))continue;
    seenReviews.add(e.id);
    const reviewed=Object.entries(e.competency_scores as Record<string,unknown>)
      .filter(([k,v])=>skill(k)&&Number.isInteger(v)&&Number(v)>=0&&Number(v)<=4).slice(0,10);
    if(!reviewed.length)continue;
    const id='evidence:'+e.id;
    nodes.push({id,kind:'review',title:labels[e.kind]??'Evidencia revisada',
      detail:'Revisión humana · '+reviewed.length+' competencias examinadas',
      date:e.observed_at,source:'learning_evidence_history'});
    for(const [key] of reviewed){
      usedSkills.add(key as ProvenanceCompetency);
      links.push({from:id,to:'skill:'+key,kind:'reviewed_competency'});
    }
  }
  for(const key of [...usedSkills].sort((a,b)=>PROVENANCE_COMPETENCIES[a].localeCompare(PROVENANCE_COMPETENCIES[b],'es'))){
    nodes.push({id:'skill:'+key,kind:'skill',title:PROVENANCE_COMPETENCIES[key],
      detail:'Área de aprendizaje con metas o revisiones. No indica aptitud laboral.',
      date:null,source:'competency_catalog'});
  }
  let prismaTruncated=false;
  if(input.prisma?.source==='authorized_individual_season_map_v1'&&input.prismaStatus==='available'){
    const original=input.prisma.realNodes;
    const selected=original.slice(-MAX_DECISIONS);
    const validIds=new Set(selected.map(x=>x.id));
    prismaTruncated=original.length>selected.length;
    for(const item of selected){
      if(typeof item.id!=='string'||!Number.isInteger(item.sequence))continue;
      nodes.push({id:'prisma:'+item.id,kind:'prisma',title:item.title.slice(0,110),
        detail:'Elección registrada: '+item.choice.slice(0,160)+' · '+item.month,
        // PRISMA M01-M12 is a story chapter, not a calendar timestamp.
        date:null,source:'prisma_consented_attempt'});
    }
    for(const edge of input.prisma.realEdges){
      if(!validIds.has(edge.from)||!validIds.has(edge.to))continue;
      links.push({from:'prisma:'+edge.from,to:'prisma:'+edge.to,
        kind:edge.kind==='observed_cause'?'prisma_carry':edge.kind==='chosen'?'prisma_sequence':'prisma_chronology'});
    }
  }
  const ids=new Set(nodes.map(n=>n.id));
  return {nodes,links:links.filter(link=>ids.has(link.from)&&ids.has(link.to)),
    sources:{plans:input.plans===null?'unavailable':'ready',evidence:input.evidence===null?'unavailable':'ready',prisma:input.prismaStatus},
    truncated:{plans:allPlans.length>MAX_PLANS,evidence:allReviews.length>MAX_REVIEWS,prisma:prismaTruncated},asOf:input.asOf};
}
