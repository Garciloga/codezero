/** Baseline from actual reviewed competency summaries, not self-ratings. */
export type PersonalCompetency={
 key:string;name:string;level:number;count:number;expected:number|null;
};
export type PersonalInsight={
 key:string;name:string;status:'insufficient'|'reinforce'|'on_track';
 level:number|null;expected:number|null;reason:string;
};
export function personalInsights(skills:readonly PersonalCompetency[]):PersonalInsight[]{
 return skills.filter(x=>typeof x.key==='string'&&typeof x.name==='string').map(x=>{
  const supported=Number.isSafeInteger(x.count)&&x.count>=3&&Number.isFinite(x.level)&&x.level>=0&&x.level<=4;
  const expected=Number.isFinite(x.expected)&&x.expected!==null&&x.expected>=1&&x.expected<=4?x.expected:null;
  const status=!supported?'insufficient':expected!==null&&x.level<expected?'reinforce':'on_track';
  const reason=status==='insufficient'
   ?'Todavía no existe evidencia suficiente para comparar niveles.'
   :status==='reinforce'
    ?'Las evidencias de aprendizaje indican un nivel inferior a la referencia formativa del puesto.'
    :'Hay evidencia suficiente para una referencia orientativa; continúa practicando y buscando retroalimentación.';
  return {key:x.key,name:x.name,status,level:supported?x.level:null,expected,reason};
 });
}
export function nextPersonalFocus(skills:readonly PersonalCompetency[]):PersonalInsight|null{
 const insights=personalInsights(skills);
 return insights.find(x=>x.status==='reinforce')??insights.find(x=>x.status==='insufficient')??insights[0]??null;
}
