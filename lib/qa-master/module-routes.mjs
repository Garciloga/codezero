import {QA_MODULES,resolveJourneyPath} from './catalog.mjs';
/** Read-only checks use the real separately logged-in QA identities. No route smoke is a stateful certificate. */
export async function runModuleRoutes({person,visit,orgA}){
 const results=[];
 for(const module of QA_MODULES){
  const checks=[];
  for(const [index,journey] of module.journeys.entries()){
   try{
    const path=resolveJourneyPath(journey,orgA);
    const actor=person(journey.role);
    const response=await visit(actor,path);
    const expectedPath=new URL(path,'https://qa.invalid').pathname;
    let pass=journey.expect==='allow'
      ?response.status===200&&response.path===expectedPath
      :[401,403,404].includes(response.status)||['/login','/inicio','/dashboard'].includes(response.path)&&response.path!==expectedPath;
    if(pass&&journey.expect==='allow'&&journey.marker==='support-tickets')pass=await actor.page.locator('#support-tickets').count()>0;
    if(pass&&journey.expect==='allow'&&journey.marker==='ticket')pass=await actor.page.getByRole('heading',{name:/ticket|casos de soporte/i}).count()>0;
    checks.push({id:'route-'+(index+1),role:journey.role,status:pass?'PASS':'FAIL',http:response.status});
   }catch{checks.push({id:'route-'+(index+1),role:journey.role,status:'BLOCKED',reason:'QA_ROUTE_CHECK_UNAVAILABLE'});}
  }
  for(const [index,journey] of module.journeys.entries()){
   if(journey.expect!=='allow'||!journey.path.includes('{orgA}'))continue;
   try{
    const path=resolveJourneyPath(journey,orgA);
    const response=await visit(person('outsider'),path);
    const denied=[401,403,404].includes(response.status)||['/login','/inicio','/dashboard'].includes(response.path);
    checks.push({id:'tenant-negative-'+(index+1),role:'outsider',status:denied?'PASS':'FAIL',http:response.status});
   }catch{checks.push({id:'tenant-negative-'+(index+1),role:'outsider',status:'BLOCKED',reason:'QA_ROUTE_CHECK_UNAVAILABLE'});}
  }
  results.push({module:module.id,status:checks.some(c=>c.status==='FAIL')?'FAIL':checks.some(c=>c.status==='BLOCKED')?'BLOCKED':'PASS',checks,statefulCertified:false,externalPending:module.external});
 }
 return results;
}
