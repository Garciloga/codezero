import {isUuid} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {supportSession} from '../../../../lib/support-session';
import {getServerUser} from '../../../../lib/supabase-server';
import {impactCenterEnabled,impactCsv,parseInterventions,scenarioCsv,simulateTalent,type TalentScenario} from '../../../../lib/evolution/impact-center';
import {COMPETENCIES} from '../../../../lib/competency-matrix';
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
 const sp=new URL(req.url).searchParams,org=sp.get('organization_id');if(!org||!isUuid(org))return new Response(null,{status:400,headers});
 const {data:{user}}=await getServerUser();if(!user)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('impact-export:'+user.id,20,600)).allowed)return new Response(null,{status:429,headers});
 let data;try{data=await loadImpactCenter(org,trailingMonths(new Date(),6));}catch{return new Response(null,{status:503,headers});}
 if(!data)return new Response(null,{status:403,headers});
 if(data.view.suppressed)return new Response(null,{status:409,headers});
 const {locale}=await localeContext(),t=impactCopy(locale),names=competencyProvenanceCopy(locale).names;
 const sim=(s:'a'|'b')=>parseInterventions(Object.keys(COMPETENCIES).map(k=>sp.get(`${s}_${k}`)?`${k}:${sp.get(`${s}_${k}`)}`:'').filter(Boolean).join(','));
 const scenarios=(['a','b'] as const).flatMap(s=>{const l=sim(s);const r=l.length?simulateTalent(data.view,l,s==='a'?t.scenarioA:t.scenarioB):null;return r?[r]:[];}) as TalentScenario[];
 if(scenarios.length)return new Response('\uFEFF'+scenarioCsv(data.view,scenarios,k=>names[k],t.scenarioCsv),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="escenario-${data.view.readAt.slice(0,10)}.csv"`}});
 return new Response('﻿'+impactCsv(data.view,k=>names[k],t.csv),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="impacto-${data.view.readAt.slice(0,10)}.csv"`}});
}
