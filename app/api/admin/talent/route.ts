import {isTrustedBrowserRequest} from '../../../../lib/security';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {talentSession} from '../../../../lib/talent/crm/server';
import {talentFixtureEnabled} from '../../../../lib/talent/crm/feature';
import {runTalentAction} from '../../../../lib/talent/crm/actions';
import {TalentError} from '../../../../lib/talent/crm/contract';

/** talent-02 · single form endpoint for the owner talent workspace. */
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const session=await talentSession();
 if(!session)return new Response(null,{status:404});
 if(!talentFixtureEnabled()){
  const limited=await consumeRateLimit('talent-crm:'+session.actor.id,120,600).catch(()=>null);
  if(!limited?.allowed)return new Response(null,{status:429});
 }
 const form=await boundedForm(req,40_000).catch(()=>null);
 if(!form)return new Response(null,{status:400});
 const input:Record<string,string>={};
 for(const [k,v] of form.entries())if(typeof v==='string')input[k]=v;
 const back=/^\/admin\/talent(\/[0-9a-z/-]*)?$/i.test(input.return_to??'')?input.return_to:'/admin/talent';
 let target:string,result='saved';
 try{target=await runTalentAction(session.crm,session.adapter,input);}
 catch(e){target=back;result=e instanceof TalentError?e.code:'ERROR';if(!(e instanceof TalentError))console.error('talent_action_failed',input.action);}
 // Relative Location: stays on the origin the browser used (behind proxies req.url may differ).
 const url=new URL(target,'http://talent.invalid');url.searchParams.set('result',result);
 return new Response(null,{status:303,headers:{location:url.pathname+url.search,'cache-control':'no-store'}});
}
