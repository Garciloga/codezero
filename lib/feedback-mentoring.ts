/**
 * Bloque 3 · B3.6 · Feedback 180°/360° y mentorías internas. Validación y agrupación para mostrar.
 * El anonimato y quién puede leer se aplican en SQL (feedback_results); aquí no se relaja nada.
 */
export const RELATION_LABELS={self:'Tu autoevaluación',manager:'Tu manager',peer:'Colegas',report:'Personas que te reportan'} as const;
export type Relation=keyof typeof RELATION_LABELS;
export const MIN_ANONYMOUS=3;
export type ResultRow={relation:Relation;author_visible:boolean;strengths:string;improve:string;example:string|null};

export function groupResults(rows:readonly ResultRow[]){
 const order:Relation[]=['self','manager','peer','report'];
 return order.map(relation=>({relation,label:RELATION_LABELS[relation],items:rows.filter(r=>r.relation===relation)})).filter(g=>g.items.length);
}
/** Groups that exist in the request but are hidden for anonymity (fewer than 3 answers). */
export function hiddenGroups(invited:readonly {relation:Relation;submitted:boolean}[],shown:readonly ResultRow[]){
 return (['peer','report'] as Relation[]).filter(rel=>invited.some(i=>i.relation===rel)&&!shown.some(s=>s.relation===rel));
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function parseFeedbackStart(f:{kind:unknown;focus:unknown;days:unknown;reviewers:unknown[]}){
 const kind=String(f.kind),focus=String(f.focus??'').trim(),days=Number(f.days);
 const reviewers=[...new Set(f.reviewers.map(String))].filter(x=>uuid.test(x));
 if(!['180','360'].includes(kind)||focus.length<10||focus.length>500||!Number.isInteger(days)||days<7||days>30)return null;
 if(kind==='360'&&(reviewers.length<3||reviewers.length>12))return null;
 return {kind,focus,days,reviewers:kind==='360'?reviewers:[]};
}
export function parseFeedbackAnswer(f:{strengths:unknown;improve:unknown;example:unknown}){
 const strengths=String(f.strengths??'').trim(),improve=String(f.improve??'').trim(),example=String(f.example??'').trim();
 if(strengths.length<10||strengths.length>3000||improve.length<10||improve.length>3000||example.length>3000)return null;
 return {strengths,improve,example};
}
export type Pair={id:string;mentor_id:string;mentee_id:string;goal:string;mentor_accepted_at:string|null;mentee_accepted_at:string|null;ended_at:string|null};
export function pairState(p:Pair,me:string):'active'|'waiting_me'|'waiting_other'|'ended'{
 if(p.ended_at)return 'ended';
 if(p.mentor_accepted_at&&p.mentee_accepted_at)return 'active';
 const mine=me===p.mentor_id?p.mentor_accepted_at:p.mentee_accepted_at;
 return mine?'waiting_other':'waiting_me';
}
