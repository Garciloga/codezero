import {NextResponse} from 'next/server';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {isHarkatCountryCode,isHarkatMailLanguage} from '../../../../../../lib/harkat/communications-geography';

export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const limit=await consumeRateLimit('harkat-geo:'+staff.user.id,150,3600);
 if(!limit.allowed)return new Response(null,{status:429});
 let data:FormData;
 try{data=await boundedForm(req,1600);}catch{return new Response(null,{status:413});}
 const account=String(data.get('account_id')??'');
 const country=String(data.get('country_code')??'');
 const language=String(data.get('locale')??'');
 const back=(result:string)=>NextResponse.redirect(new URL('/admin/crm/comunicaciones/idiomas?result='+result,req.url),303);
 if(!isUuid(account)||!isHarkatCountryCode(country)||!isHarkatMailLanguage(language))return back('invalid');
 const admin=createAdminSupabase();
 const saved=await admin.rpc('harkat_set_account_communication_geo',{
  p_actor:staff.user.id,p_account:account,p_country:country,p_locale:language,p_source:'manual'
 });
 return back(saved.error||saved.data!==true?'unavailable':'saved');
}
