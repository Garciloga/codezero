import type {ProvenanceAtlas,ProvenanceNode,ProvenanceLink} from './enterprise-provenance-atlas.ts';

/**
 * Read-only, consent-aware continuity between independent enterprise modules.
 * A link signifies a verifiable foreign key, never an inferred effect on work.
 * Recommendations are transparent, deterministic UI hints, NOT generated AI
 * judgments of employees or automated employment decisions.
 */
export type MentorPair={
  id:string;mentor_id:string;mentee_id:string;mentor_accepted_at:string|null;
  mentee_accepted_at:string|null;ended_at:string|null;created_at:string;
};
export type MentoringSession={
  id:string;pair_id:string;created_at:string;scheduled_at:string;state:string;
};
export type TrainingCampaign={
  id:string;created_by:string;recipient_ids:string[];title:string;state:string;
  created_at:string;dispatched_at:string|null;
};
export type TrainingCampaignResult={
  campaign_id:string;recipient_id:string;decision:string;
  processed_at:string|null;email_queued:boolean;
};
export type ContinuityInputs={
  pairs:readonly MentorPair[]|null;sessions:readonly MentoringSession[]|null;
  campaigns:readonly TrainingCampaign[]|null;
  campaignResults:readonly TrainingCampaignResult[]|null;
};
export type ContinuityStatus='ready'|'unavailable'|'restricted';
export type ContinuitySources={
  mentoring:ContinuityStatus;mentoringSessions:ContinuityStatus;
  campaigns:ContinuityStatus;campaignResults:ContinuityStatus;
};
export type NaraEvidenceHint={
  id:string;title:string;detail:string;nodeId:string;route:'plans'|'mentoring-sessions'|'training-campaigns'|'enterprise-projects';
};
const CUT={pairs:8,sessions:16,campaigns:12,results:16};
const completeStates=new Set(['approved','accepted','completed']);
function safe(text:unknown,fallback:string){
  return typeof text==='string'&&text.trim()?text.trim().replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,90):fallback;
}
function valid(date:unknown,cutoff:number){
  return typeof date==='string'&&Number.isFinite(Date.parse(date))&&Date.parse(date)<=cutoff;
}
function unique<T>(rows:readonly T[],identity:(x:T)=>string,sort:(x:T)=>string,max:number){
  const seen=new Set<string>(),items:T[]=[];
  for(const item of [...rows].sort((a,b)=>sort(b).localeCompare(sort(a)))){
    const id=identity(item);
    if(!id||seen.has(id))continue;
    seen.add(id);items.push(item);
  }
  return {items:items.slice(0,max),truncated:items.length>max};
}
export function extendEnterpriseContinuity(base:ProvenanceAtlas,input:{
  data:ContinuityInputs;memberId:string;viewerId:string;asOf:string;campaignAccess:boolean;
}):ProvenanceAtlas{
  const cutoff=Date.parse(input.asOf);
  if(!Number.isFinite(cutoff)||!input.memberId||!input.viewerId)throw Error('CONTINUITY_INVALID_SCOPE');
  const nodes:ProvenanceNode[]=[...base.nodes],links:ProvenanceLink[]=[...base.links];
  const allowedPairs=(input.data.pairs??[]).filter(pair=>pair&&typeof pair.id==='string'&&
    pair.mentee_id===input.memberId&&pair.mentor_id===input.viewerId&&
    valid(pair.mentor_accepted_at,cutoff)&&valid(pair.mentee_accepted_at,cutoff)&&
    pair.ended_at===null&&valid(pair.created_at,cutoff));
  const pairs=unique(allowedPairs,p=>p.id,p=>p.created_at,CUT.pairs);
  const pairIds=new Set(pairs.items.map(p=>p.id));
  for(const pair of pairs.items){
    nodes.push({id:'mentor-pair:'+pair.id,kind:'operation',source:'mentoring_pairs',
      title:'Mentoría aceptada por ambas partes',
      detail:'Acuerdo activo, visible únicamente para los participantes.',date:pair.created_at});
  }
  const allowedSessions=(input.data.sessions??[]).filter(s=>s&&typeof s.id==='string'&&
    pairIds.has(s.pair_id)&&valid(s.created_at,cutoff));
  const sessions=unique(allowedSessions,s=>s.id,s=>s.created_at,CUT.sessions);
  for(const session of sessions.items){
    const id='mentor-session:'+session.id;
    nodes.push({id,kind:'operation',source:'suite_mentoring_sessions',
      title:'Sesión de mentoría',detail:'Estado registrado: '+safe(session.state,'Sin estado'),
      date:session.created_at});
    links.push({from:'mentor-pair:'+session.pair_id,to:id,kind:'mentoring_session'});
  }

  // A campaign is only in scope when this viewer created it AND the member is
  // an explicit recipient. The campaign outcome is a processing decision,
  // NOT course completion, certification, email delivery, or learning impact.
  const allowedCampaigns=input.campaignAccess?(input.data.campaigns??[]).filter(c=>
    c&&typeof c.id==='string'&&c.created_by===input.viewerId&&
    Array.isArray(c.recipient_ids)&&c.recipient_ids.includes(input.memberId)&&
    valid(c.created_at,cutoff)):[];
  const campaigns=unique(allowedCampaigns,c=>c.id,c=>c.created_at,CUT.campaigns);
  const campaignIds=new Set(campaigns.items.map(c=>c.id));
  for(const campaign of campaigns.items){
    nodes.push({id:'campaign:'+campaign.id,kind:'operation',source:'suite_training_campaigns',
      title:'Campaña: '+safe(campaign.title,'Sin título'),
      detail:'Estado registrado: '+safe(campaign.state,'Sin estado')+' · destinatario explícito.',
      date:campaign.created_at});
  }
  const allowedResults=input.campaignAccess?(input.data.campaignResults??[]).filter(r=>
    r&&r.recipient_id===input.memberId&&campaignIds.has(r.campaign_id)&&
    (!r.processed_at||valid(r.processed_at,cutoff))):[];
  const results=unique(allowedResults,r=>r.campaign_id+'#'+r.recipient_id,
    r=>r.processed_at??'',CUT.results);
  for(const result of results.items){
    const id='campaign-result:'+result.campaign_id+':'+result.recipient_id;
    nodes.push({id,kind:'operation',source:'suite_training_campaign_results',
      title:'Procesamiento de asignación',
      detail:'Decisión de envío: '+safe(result.decision,'Sin estado')+
        (result.email_queued?' · correo en cola, no entregado':' · sin correo en cola'),
      date:result.processed_at});
    links.push({from:'campaign:'+result.campaign_id,to:id,kind:'campaign_delivery'});
  }
  // Existing project audit events can show a completed *workflow state* as
  // a verified process result, not revenue, promotion or job performance.
  let completedAudits=0;
  for(let i=0;i<nodes.length;i++){
    const node=nodes[i];
    if(node.source!=='suite_enterprise_project_events')continue;
    const candidate=base.nodes.find(item=>item.id===node.id);
    const auditState=candidate?.detail.match(/→\s*([a-z_]+)\s*$/i)?.[1];
    if(auditState&&completeStates.has(auditState.toLowerCase())){
      nodes[i]={...node,kind:'outcome',
        title:'Resultado de proceso auditado',
        detail:'Transición registrada a '+auditState+'; no es un indicador económico ni una evaluación laboral.'};
      completedAudits++;
    }
  }
  const ids=new Set(nodes.map(n=>n.id));
  const includedLinks=links.filter(l=>ids.has(l.from)&&ids.has(l.to));
  const hints:NaraEvidenceHint[]=[];
  if(base.sources.plans==='ready'&&base.operational?.checkins==='ready'){
    const plan=nodes.find(n=>n.kind==='plan'&&!includedLinks.some(l=>l.from===n.id&&l.kind==='plan_checkin'));
    if(plan)hints.push({id:'checkin-visibility',title:'Revisar seguimiento del plan',
      detail:'Este plan no tiene un seguimiento compartido visible aquí. Verifica con la persona si desea registrar o compartir uno.',
      nodeId:plan.id,route:'plans'});
  }
  if(input.data.pairs!==null&&input.data.sessions!==null){
    const pair=nodes.find(n=>n.source==='mentoring_pairs'&&!includedLinks.some(l=>l.from===n.id&&l.kind==='mentoring_session'));
    if(pair)hints.push({id:'mentoring-session',title:'Coordinar la siguiente mentoría',
      detail:'Existe un acuerdo activo entre ambas partes y no aparece una sesión autorizada en esta vista.',
      nodeId:pair.id,route:'mentoring-sessions'});
  }
  if(input.campaignAccess&&input.data.campaigns!==null&&input.data.campaignResults!==null){
    const campaign=nodes.find(n=>n.source==='suite_training_campaigns'&&!includedLinks.some(l=>l.from===n.id&&l.kind==='campaign_delivery'));
    if(campaign)hints.push({id:'campaign-status',title:'Verificar procesamiento de la campaña',
      detail:'La persona figura como destinataria, pero no hay resultado de procesamiento visible. Esto no indica que el curso no se haya realizado.',
      nodeId:campaign.id,route:'training-campaigns'});
  }
  if(completedAudits>0){
    const audited=nodes.find(n=>n.kind==='outcome')!;
    hints.push({id:'project-process',title:'Revisar cierre documentado del proyecto',
      detail:'El historial contiene un estado de proceso final. Comprueba el acta o evidencia original antes de atribuir resultados de negocio.',
      nodeId:audited.id,route:'enterprise-projects'});
  }
  return {...base,nodes,links:includedLinks,
    continuity:{
      mentoring:input.data.pairs===null?'unavailable':'ready',
      mentoringSessions:input.data.sessions===null?'unavailable':'ready',
      campaigns:!input.campaignAccess?'restricted':input.data.campaigns===null?'unavailable':'ready',
      campaignResults:!input.campaignAccess?'restricted':input.data.campaignResults===null?'unavailable':'ready',
    },
    naraHints:hints.slice(0,4),verifiedOutcomes:completedAudits,
    truncated:{...base.truncated,
      continuity:pairs.truncated||sessions.truncated||campaigns.truncated||results.truncated},
  };
}
