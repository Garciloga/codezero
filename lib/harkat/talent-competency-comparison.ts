/**
 * Owner-only Talent comparison: declared abilities vs published catalog and employer brief.
 * Never computes hiring fitness, a score, ranking or an automated decision.
 * Matching text is a browsing aid; reviewed practical evidence remains authoritative.
 */
export type CompetencySource='catalog'|'company'|'both';
export type CompetencyComparison={name:string;source:CompetencySource;declared:boolean};
export const normalizeCompetency=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').replace(/\s+/g,' ').trim();
export function compareCompetencies(
 catalog:readonly string[],company:readonly string[],declared:readonly string[]
):CompetencyComparison[]{
 const byName=new Map<string,{name:string;inCatalog:boolean;inCompany:boolean}>();
 for(const [source,skills] of [['catalog',catalog],['company',company]] as const){
  for(const original of skills){
   const name=String(original??'').trim(),key=normalizeCompetency(name);
   if(!key)continue;
   const value=byName.get(key)??{name,inCatalog:false,inCompany:false};
   if(source==='catalog')value.inCatalog=true;
   else value.inCompany=true;
   byName.set(key,value);
  }
 }
 const stated=new Set(declared.map(normalizeCompetency).filter(Boolean));
 return [...byName].map(([key,c])=>({
  name:c.name,source:c.inCatalog&&c.inCompany?'both':c.inCatalog?'catalog':'company',
  declared:stated.has(key)
 }));
}
