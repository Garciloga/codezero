import {boundedForm} from '../../../../lib/bounded-form';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {supportSession} from '../../../../lib/support-session';
import {accountNavigation} from '../../../../lib/organization-server';
import {roleTrainingSession} from '../../../../lib/role-training-server';
import {readTrainingPerson} from '../../../../lib/role-training-reader';
import {createAdminSupabase} from '../../../../lib/admin';
import {competencyEvolution} from '../../../../lib/detroid/competency-evolution';
import {monthlyEvolution,trailingMonths} from '../../../../lib/evolution/monthly-evolution';
import {evolutionShareEnabled,shareSnapshot} from '../../../../lib/evolution/share-card';
import {newShareToken,pgBytea} from '../../../../lib/evolution/skillproof/proofs';

const headers={'Cache-Control':'private, no-store'};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Opt-in share of the owner's own monthly evolution. The snapshot is computed here, never sent by the browser. */
export async function POST(req:Request){
 if(!evolutionShareEnabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req)||await supportSession())return new Response(null,{status:403,headers});
 const account=await accountNavigation(),session=await roleTrainingSession();
 if(!account||!session||session.user.id!==account.user.id)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('evolution-share:'+session.user.id,20,600)).allowed)return new Response(null,{status:429,headers});
 let f:FormData;try{f=await boundedForm(req,2000);}catch{return new Response(null,{status:413,headers});}
 const action=String(f.get('action')),back=(q:Record<string,string>)=>new URL('/mi-evolucion?'+new URLSearchParams(q),req.url);
 const db=createAdminSupabase();
 if(action==='revoke'){const id=String(f.get('id'));if(!UUID.test(id))return new Response(null,{status:400,headers});
  const {error}=await db.rpc('revoke_evolution_share',{p_actor:session.user.id,p_id:id});return Response.redirect(back(error?{share_error:'1'}:{share_done:'revoke'}),303);}
 if(action!=='create')return new Response(null,{status:400,headers});
 const days=Number(f.get('days'));if(![7,30,90].includes(days))return new Response(null,{status:400,headers});
 const org=account.organization?.organization_id??null,now=new Date();
 let snapshot;try{
  const person=await readTrainingPerson(session,session.user.id,org,now);if(!person)return new Response(null,{status:403,headers});
  snapshot=shareSnapshot(monthlyEvolution(competencyEvolution({scope:{userId:session.user.id,organizationId:org},evidence:person.evidence,profile:person.profile,...trailingMonths(now,12),now}),person.evidence));
 }catch{return Response.redirect(back({share_error:'1'}),303);}
 const token=newShareToken();
 const {error}=await db.rpc('create_evolution_share',{p_actor:session.user.id,p_token_hash:pgBytea(token.hash),p_snapshot:snapshot,p_days:days,p_show_name:f.get('show_name')==='on'});
 if(error)return Response.redirect(back({share_error:error.message.includes('TOO_MANY_LINKS')?'limit':'1'}),303);
 const url=back({share_done:'create'});url.hash='share='+token.token;return Response.redirect(url,303);
}
