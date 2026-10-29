/** Presentation only. Input links must already be filtered by server-supplied permissions. */
export type NavigationGroup = {title:string;items:string[][]};
export const ORBIT_MODULES = ['INICIO','ACADEMIA','PERSONAS','EQUIPOS','PRISMA','ANALÍTICA','OPERACIÓN','ADMINISTRACIÓN'] as const;
export function navigationPath(href:string){return href.split(/[?#]/)[0];}
export function navigationMatch(path:string,href:string){
 const target=navigationPath(href);
 return target!=='/'&&(path===target||path.startsWith(target+'/'));
}
export function activeDestination(groups:NavigationGroup[],path:string){
 return groups.flatMap(group=>group.items.map(item=>({group:group.title,item})))
  .filter(({item})=>navigationMatch(path,item[1]))
  .sort((a,b)=>navigationPath(b.item[1]).length-navigationPath(a.item[1]).length)[0]??null;
}
export function orbitNavigation(groups:NavigationGroup[],extras:string[][]=[]):NavigationGroup[]{
 const buckets=new Map<string,string[][]>(ORBIT_MODULES.map(name=>[name,[]]));
 const seen=new Set<string>();
 for(const group of [...groups,{title:'',items:extras}])for(const item of group.items){
  const href=item[1];if(!href||seen.has(href))continue;seen.add(href);
  const path=navigationPath(href);
  let module:typeof ORBIT_MODULES[number]='ACADEMIA';
  if(path==='/inicio')module='INICIO';
  else if(path.startsWith('/detroid'))module='PRISMA';
  else if(path.startsWith('/analytics')||path.startsWith('/bi/'))module='ANALÍTICA';
  else if(path.startsWith('/admin')||/\/(invite|permissions|billing|modules|continuity)$/.test(path)||['/profile','/modules'].includes(path))module='ADMINISTRACIÓN';
  else if(['/news','/help','/notifications','/descargas','/mobile'].includes(path)||/\/(messages|history|api)$/.test(path))module='OPERACIÓN';
  else if(/\/(people)$/.test(path)||['/pasaporte','/competencies','/oportunidades','/mentoring','/community'].includes(path))module='PERSONAS';
  else if(/\/(playbooks|eco|league|courses)(?:\/|$)/.test(path))module='ACADEMIA';
  else if(path.startsWith('/teams'))module='EQUIPOS';
  buckets.get(module)!.push(item);
 }
 return [...buckets].filter(([,items])=>items.length).map(([title,items])=>({title,items}));
}
