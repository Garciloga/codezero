export type TalentCriterion={name:string;weight:number};
export type TalentRating={name:string;score:number;evidence:string};
const excluded=/(?:\bedad\b|g[eé]nero|\bsexo\b|\braza\b|religio|\bsalud\b|embarazo|estado civil|orientaci[oó]n sexual|discapacidad)/i;
export function parseTalentRubric(data:unknown):TalentCriterion[]|null{
 if(!Array.isArray(data)||data.length<2||data.length>10)return null;
 const seen=new Set<string>(),result:TalentCriterion[]=[];
 for(const entry of data){
  if(!entry||typeof entry!=='object')return null;
  const row=entry as Record<string,unknown>,name=typeof row.name==='string'?row.name.trim():'';
  const weight=Number(row.weight),key=name.toLocaleLowerCase('es-MX');
  if(name.length<3||name.length>100||excluded.test(name)||seen.has(key)||!Number.isInteger(weight)||weight<1||weight>99)return null;
  seen.add(key);result.push({name,weight});
 }
 return result.reduce((n,r)=>n+r.weight,0)===100?result:null;
}
export function scoreTalentCandidate(rubric:TalentCriterion[],data:unknown){
 const validated=parseTalentRubric(rubric);
 if(!validated||!Array.isArray(data)||data.length!==validated.length)return null;
 const evidence:({name:string;weight:number;score:number;evidence:string})[]=[];
 for(let i=0;i<validated.length;i++){
  const item=data[i] as Record<string,unknown>|null;
  const rating=Number(item?.score),description=typeof item?.evidence==='string'?item.evidence.trim():'';
  if(item?.name!==validated[i].name||!Number.isInteger(rating)||rating<0||rating>100||description.length<20||description.length>1500)return null;
  evidence.push({...validated[i],score:rating,evidence:description});
 }
 const weighted=Math.round(evidence.reduce((sum,r)=>sum+r.weight*r.score,0)/100);
 return {weighted,evidence};
}
