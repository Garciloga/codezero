import {accountNavigation} from '../../../../lib/organization-server';
import {trainingPerson,roleTrainingEnabled} from '../../../../lib/role-training-server';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {personalEvidenceCsv} from '../../../../lib/skills-intelligence/personal-evidence';

/** Private download. Never accepts user_id or organization_id from the request. */
export async function GET(){
 const account=await accountNavigation();
 if(!account)return new Response(null,{status:401,headers:{'Cache-Control':'no-store'}});
 if(account.profile?.status!=='active')return new Response(null,{status:403,headers:{'Cache-Control':'no-store'}});
 if(!roleTrainingEnabled())return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 try{
  const rate=await consumeRateLimit('personal-evidence-export:'+account.user.id,5,3600);
  if(!rate.allowed)return new Response(null,{status:429,headers:{'Retry-After':String(rate.retry_after_seconds),'Cache-Control':'no-store'}});
  const org=account.organization?.organization_id??null;
  const person=await trainingPerson(account.user.id,org);
  if(!person)return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  return new Response(personalEvidenceCsv(person.evidence),{
   headers:{
    'Content-Type':'text/csv; charset=utf-8',
    'Content-Disposition':'attachment; filename="garciloga-evidencias-personales.csv"',
    'Cache-Control':'private, no-store, max-age=0',
    'X-Content-Type-Options':'nosniff',
   },
  });
 }catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});}
}
