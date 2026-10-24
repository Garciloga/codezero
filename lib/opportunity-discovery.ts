/** Provider payloads are untrusted data. Never render their HTML or fetch their URLs. */
export type DiscoveryQuery = {query:string;country:string;page:number};
export type DiscoveredVacancy = {id:string;company:string;title:string;location:string;url:string;publishedOn?:string;salary?:string;note:string;source:"Himalayas"};
export function discoveryQuery(input:unknown):DiscoveryQuery{
  if(!input||typeof input!=="object"||Array.isArray(input))throw Error("INVALID_QUERY");
  const v=input as Record<string,unknown>;
  if(typeof v.query!=="string"||v.query.trim().length<2||v.query.length>120)throw Error("INVALID_QUERY");
  const country=v.country===undefined?"MX":v.country;
  if(typeof country!=="string"||!(country===""||/^[A-Z]{2}$/.test(country)))throw Error("INVALID_COUNTRY");
  const page=v.page===undefined?1:v.page;
  if(typeof page!=="number"||!Number.isInteger(page)||page<1||page>20)throw Error("INVALID_PAGE");
  return {query:v.query.trim(),country,page};
}
function plain(v:unknown,max:number){return typeof v==="string"?v.replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim().slice(0,max):"";}
export function canonicalVacancyUrl(input:unknown){
  if(typeof input!=="string"||input.length>500)return null;
  try{const u=new URL(input);if(u.protocol!=="https:"||u.username||u.password||u.port||u.hostname!=="himalayas.app"||!/^\/companies\/[^/]+\/jobs\/[^/]+\/?$/.test(u.pathname))return null;return u.origin+u.pathname.replace(/\/$/,"");}catch{return null;}
}
export function normalizeDiscovery(payload:unknown,now=Date.now()){
  if(!payload||typeof payload!=="object"||!Array.isArray((payload as {jobs?:unknown}).jobs))throw Error("INVALID_PROVIDER");
  const raw=payload as {jobs:unknown[];totalCount?:unknown;updatedAt?:unknown};
  const seen=new Set<string>();const jobs:DiscoveredVacancy[]=[];
  for(const item of raw.jobs.slice(0,100)){
    if(!item||typeof item!=="object")continue;const j=item as Record<string,unknown>;
    const url=canonicalVacancyUrl(j.guid)??canonicalVacancyUrl(j.applicationLink);
    const title=plain(j.title,160),company=plain(j.companyName,120);
    if(!url||!title||!company||seen.has(url))continue;
    if(typeof j.expiryDate==="number"&&j.expiryDate>0&&j.expiryDate*1000<=now)continue;
    const locations=Array.isArray(j.locationRestrictions)?j.locationRestrictions.filter((x):x is string=>typeof x==="string"):[];
    const period:Record<string,string>={hourly:"hora",weekly:"semana",fortnightly:"quincena",monthly:"mes",annual:"año"};
    const amounts=[j.minSalary,j.maxSalary].filter((n):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>0);
    const currency=typeof j.currency==="string"&&/^[A-Z]{3}$/.test(j.currency)?j.currency:"";
    const salary=amounts.length?`${currency} ${[...new Set(amounts)].map(n=>n.toLocaleString("es-MX")).join(" – ")} / ${period[String(j.salaryPeriod)]??"año"}`.trim():undefined;
    const date=typeof j.pubDate==="number"&&j.pubDate>0&&j.pubDate*1000<=now?new Date(j.pubDate*1000).toISOString().slice(0,10):undefined;
    seen.add(url);jobs.push({id:url,url,title,company,source:"Himalayas",location:plain(locations.length?locations.join(", "):"Remoto · internacional",120),note:plain(j.excerpt,1600),...(salary?{salary}:{}),...(date?{publishedOn:date}:{})});
  }
  return {jobs:jobs.slice(0,20),total:typeof raw.totalCount==="number"&&Number.isFinite(raw.totalCount)?Math.max(0,raw.totalCount):jobs.length,updatedAt:typeof raw.updatedAt==="number"&&Number.isFinite(raw.updatedAt)&&raw.updatedAt>0?new Date(raw.updatedAt*1000).toISOString():null};
}
