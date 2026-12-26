import type {ProvenanceAtlas,ProvenanceLink,ProvenanceLinkKind,ProvenanceNode} from './enterprise-provenance-atlas.ts';

/**
 * Evidence paths, not causal inference. Only already-authorized atlas nodes are
 * considered. A PRISMA replay carry remains separate from operational foreign
 * keys and never connects to employee performance, recruitment or finances.
 * Graph is in-memory/read-only; it never queries a tenant or invents relations.
 */
export const TRACE_KINDS = [
  'plan_checkin','project_event','mentoring_session','campaign_delivery','prisma_carry',
] as const;
export type VerifiedTraceKind=typeof TRACE_KINDS[number];
export type TraceClass='registered_reference'|'prisma_replay';
export type ImpactTrace={
  key:string;direction:'towards'|'from';
  nodeIds:string[];kinds:VerifiedTraceKind[];
  traceClass:TraceClass;steps:number;
};
export type ImpactTraceResult={
  focalId:string|null;
  traces:ImpactTrace[];
  verifiedReferences:number;
  prismaCarries:number;
  auditedProcessResults:number;
  missingSources:string[];
  incomplete:boolean;
  cutoff:string;
};
const MAX_NODES=600,MAX_EDGES=1400,MAX_PATHS=32,MAX_DEPTH=4;
const isTraceKind=(kind:ProvenanceLinkKind):kind is VerifiedTraceKind=>
  (TRACE_KINDS as readonly string[]).includes(kind);
const kindSource=(node:ProvenanceNode,source:ProvenanceNode['source']):boolean=>node.source===source;
function validEdge(edge:ProvenanceLink,nodes:Map<string,ProvenanceNode>):edge is ProvenanceLink&{kind:VerifiedTraceKind}{
  if(!isTraceKind(edge.kind)||edge.from===edge.to)return false;
  const a=nodes.get(edge.from),b=nodes.get(edge.to);
  if(!a||!b)return false;
  switch(edge.kind){
    case 'plan_checkin':return kindSource(a,'learning_development_plans')&&kindSource(b,'suite_growth_checkins');
    case 'project_event':return kindSource(a,'suite_enterprise_projects')&&kindSource(b,'suite_enterprise_project_events');
    case 'mentoring_session':return kindSource(a,'mentoring_pairs')&&kindSource(b,'suite_mentoring_sessions');
    case 'campaign_delivery':return kindSource(a,'suite_training_campaigns')&&kindSource(b,'suite_training_campaign_results');
    case 'prisma_carry':return kindSource(a,'prisma_consented_attempt')&&kindSource(b,'prisma_consented_attempt');
  }
}
function sourceStatus(atlas:ProvenanceAtlas){
  const states:{[key:string]:string|undefined}={
    Planes:atlas.sources.plans,Evidencias:atlas.sources.evidence,
    PRISMA:atlas.sources.prisma,
    Seguimientos:atlas.operational?.checkins,Reuniones:atlas.operational?.meetings,
    Proyectos:atlas.operational?.projects,Auditoría:atlas.operational?.projectEvents,
    Mentorías:atlas.continuity?.mentoring, 'Sesiones de mentoría':atlas.continuity?.mentoringSessions,
    Campañas:atlas.continuity?.campaigns, 'Resultados de campañas':atlas.continuity?.campaignResults,
  };
  return Object.entries(states).filter(([,state])=>state==='unavailable'||state==='restricted'||state==='disabled')
    .map(([name])=>name);
}
export function buildEnterpriseImpactPaths(atlas:ProvenanceAtlas,focusId:string|null):ImpactTraceResult{
  const sourceNodes=atlas.nodes.slice(0,MAX_NODES),ids=new Map(sourceNodes.map(n=>[n.id,n]));
  const raw=atlas.links.slice(0,MAX_EDGES);
  const used=new Set<string>();
  const edges=raw.filter((e):e is ProvenanceLink&{kind:VerifiedTraceKind}=>{
    if(!validEdge(e,ids))return false;
    const key=e.from+'\0'+e.to+'\0'+e.kind;
    if(used.has(key))return false;
    used.add(key);return true;
  }).sort((a,b)=>(a.from+'|'+a.to+'|'+a.kind).localeCompare(b.from+'|'+b.to+'|'+b.kind));
  const operational=edges.filter(e=>e.kind!=='prisma_carry').length;
  const internal=edges.filter(e=>e.kind==='prisma_carry').length;
  const missingSources=sourceStatus(atlas);
  const incomplete=atlas.nodes.length>MAX_NODES||atlas.links.length>MAX_EDGES||
    Object.values(atlas.truncated).some(Boolean)||missingSources.length>0;
  const cutoff=atlas.asOf;
  const selected=focusId&&ids.has(focusId)?focusId:null;
  const base={focalId:selected,verifiedReferences:operational,prismaCarries:internal,
    auditedProcessResults:sourceNodes.filter(n=>n.kind==='outcome'&&n.source==='suite_enterprise_project_events').length,
    missingSources,incomplete,cutoff};
  if(!selected)return {...base,traces:[]};
  const traces:ImpactTrace[]=[];
  // Each trace follows either FK edges OR PRISMA observed carry; never mix.
  for(const direction of ['from','towards'] as const){
    const adjacent=new Map<string,typeof edges>();
    for(const e of edges){
      const key=direction==='from'?e.from:e.to;
      adjacent.set(key,[...(adjacent.get(key)??[]),e]);
    }
    const walk=(id:string,visited:string[],kinds:VerifiedTraceKind[],mode:TraceClass|null)=>{
      if(traces.length>=MAX_PATHS)return;
      const candidates=(adjacent.get(id)??[]).filter(edge=>{
        const next=direction==='from'?edge.to:edge.from;
        const type:TraceClass=edge.kind==='prisma_carry'?'prisma_replay':'registered_reference';
        return !visited.includes(next)&&(!mode||mode===type);
      });
      if(!candidates.length||kinds.length>=MAX_DEPTH){
        if(kinds.length){
          const ordered=direction==='from'?visited:[...visited].reverse();
          const kindsOrdered=direction==='from'?kinds:[...kinds].reverse();
          traces.push({key:ordered.join('>')+'|'+kindsOrdered.join('+'),direction,
            nodeIds:ordered,kinds:kindsOrdered,traceClass:mode!,steps:kinds.length});
        }
        return;
      }
      for(const edge of candidates){
        const next=direction==='from'?edge.to:edge.from;
        const type:TraceClass=edge.kind==='prisma_carry'?'prisma_replay':'registered_reference';
        walk(next,[...visited,next],[...kinds,edge.kind],type);
        if(traces.length>=MAX_PATHS)break;
      }
    };
    walk(selected,[selected],[],null);
  }
  const seen=new Set<string>();
  return {...base,traces:traces.filter(t=>{
    if(seen.has(t.key))return false;
    seen.add(t.key);return true;
  })};
}
export function impactTraceExplanation(kind:VerifiedTraceKind){
  switch(kind){
    case 'plan_checkin':return 'Seguimiento referido explícitamente a un plan (plan_id).';
    case 'project_event':return 'Evento almacenado con referencia al proyecto (project_id).';
    case 'mentoring_session':return 'Sesión registrada en un acuerdo de mentoría aceptado (pair_id).';
    case 'campaign_delivery':return 'Procesamiento de la persona destinataria de esta campaña (campaign_id).';
    case 'prisma_carry':return 'Relación de arrastre observada dentro del motor PRISMA, en un intento compartido.';
  }
}
