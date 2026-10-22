import {academyEditor} from '../../../../lib/company-academy-server';
import {isUuid,trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {parseAcademyText,validAccent} from '../../../../lib/company-academy';
import {ROLE_WORKFLOWS} from '../../../../lib/career-role-workflows';

/** B3.3: save the whole academy at once; permissions are re-checked inside save_company_academy. */
export async function POST(req:Request){
 if(!workspaceEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const form=await boundedForm(req,120000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??'');if(!isUuid(org))return new Response(null,{status:400});
 const e=await academyEditor(org);if(!e)return new Response(null,{status:403});
 const rate=await consumeRateLimit('academy:'+e.session.user.id,30,600);if(!rate.allowed)return new Response(null,{status:429});
 const back=(p:Record<string,string>)=>{const u=new URL(`/teams/${org}/academy/edit`,req.url);for(const [k,v] of Object.entries(p))u.searchParams.set(k,v);return Response.redirect(u,303);};
 if(String(form.get('action')??'')==='member_kind'){
  const user=String(form.get('user_id')??''),kind=String(form.get('kind')??'');if(!isUuid(user))return new Response(null,{status:400});
  const {error}=await e.admin.rpc('set_member_kind',{p_org:org,p_actor:e.session.user.id,p_user:user,p_kind:kind});
  return error?back({error:error.message?.includes('FORBIDDEN')?'FORBIDDEN':'SAVE_FAILED'}):back({saved:'1'});
 }
 const title=String(form.get('title')??'').trim(),welcome=String(form.get('welcome')??'').trim(),accent=validAccent(form.get('accent'));
 if(title.length<3||title.length>120||welcome.length<20||welcome.length>3000)return back({error:'INVALID_TEXT'});
 if(accent===false)return back({error:'LOW_CONTRAST'});
 const parsed=parseAcademyText(String(form.get('items')??''),Object.keys(ROLE_WORKFLOWS));
 if('error' in parsed)return back({error:'ITEMS_'+parsed.error,line:String(parsed.line)});
 const {error}=await e.admin.rpc('save_company_academy',{p_org:org,p_actor:e.session.user.id,p_title:title,p_welcome:welcome,p_accent:accent,p_published:form.get('published')==='1',p_items:parsed.items});
 return error?back({error:error.message?.includes('INVALID_ACTIVITY')?'ITEMS_ACTIVITY':error.message?.includes('FORBIDDEN')?'FORBIDDEN':'SAVE_FAILED'}):back({saved:'1'});
}
