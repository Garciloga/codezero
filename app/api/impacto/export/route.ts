import {isUuid} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {supportSession} from '../../../../lib/support-session';
import {getServerUser} from '../../../../lib/supabase-server';
import {impactCenterEnabled,impactCsv} from '../../../../lib/evolution/impact-center';
import {loadImpactCenter} from '../../../../lib/evolution/impact-server';
import {trailingMonths} from '../../../../lib/evolution/monthly-evolution';
import {localeContext} from '../../../../lib/localization/server';
import {impactCopy} from '../../../../lib/localization/impact-center';
import {competencyProvenanceCopy} from '../../../../lib/localization/competency-provenance';

const headers={'Cache-Control':'private, no-store'};
/** Aggregates only, same authorization and suppression as the page (no names, ids or small groups). */
export async function GET(req:Request){
 if(!impactCenterEnabled())return new Response(null,{status:404,headers});
 if(await supportSession())return new Response(null,{status:403,headers});
 const org=new URL(req.url).searchParams.get('organization_id');if(!org||!isUuid(org))return new Response(null,{status:400,headers});
 const {data:{user}}=await getServerUser();if(!user)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('impact-export:'+user.id,20,600)).allowed)return new Response(null,{status:429,headers});
 let data;try{data=await loadImpactCenter(org,trailingMonths(new Date(),6));}catch{return new Response(null,{status:503,headers});}
 if(!data)return new Response(null,{status:403,headers});
 if(data.view.suppressed)return new Response(null,{status:409,headers});
 const {locale}=await localeContext(),t=impactCopy(locale),names=competencyProvenanceCopy(locale).names;
 return new Response('﻿'+impactCsv(data.view,k=>names[k],t.csv),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="impacto-${data.view.readAt.slice(0,10)}.csv"`}});
}
