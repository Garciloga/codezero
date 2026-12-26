import {workspaceUser} from '../../../../../lib/workspace-server';
import {growthAdvancedEnabled} from '../../../../../lib/growth-suite/advanced-feature';
import {isUuid,trustedWorkspaceMutation} from '../../../../../lib/workspace-sandbox';
import {itemsForMember} from '../../../../../lib/company-academy';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';

/** Acknowledges reading only; does not grant competence, certify attendance or access other roles' material. */
export async function POST(req:Request){
 if(!growthAdvancedEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();if(!session)return new Response(null,{status:401});
 const limit=await consumeRateLimit('academy-read:'+session.user.id,30,600);
 if(!limit.allowed)return new Response(null,{status:429});
 const f=await boundedForm(req,5000).catch(()=>null);
 if(!f)return new Response(null,{status:400});
 const org=String(f.get('organization_id')??'');
 const itemId=String(f.get('item_id')??''),action=String(f.get('action')??'');
 if(!isUuid(org)||!isUuid(itemId)||!['mark','unmark'].includes(action))return new Response(null,{status:400});
 const [membership,academy,item]=await Promise.all([
  session.supabase.from('organization_memberships').select('learning_position_key,member_kind')
   .eq('organization_id',org).eq('user_id',session.user.id).eq('active',true).maybeSingle(),
  session.supabase.from('organization_academies').select('published')
   .eq('organization_id',org).eq('published',true).maybeSingle(),
  session.supabase.from('organization_academy_items').select('id,organization_id,positions,audience,kind')
   .eq('organization_id',org).eq('id',itemId).maybeSingle()
 ]);
 if(membership.error||!membership.data||academy.error||!academy.data||item.error||!item.data)
  return new Response(null,{status:403});
 const kind=membership.data.member_kind==='partner'?'partner':'employee';
 if(!itemsForMember([item.data],membership.data.learning_position_key,kind).length)
  return new Response(null,{status:403});
 const base=session.supabase.from('suite_academy_read_progress');
 const r=action==='mark'
  ?await base.insert({organization_id:org,user_id:session.user.id,item_id:itemId})
  :await base.delete().eq('organization_id',org).eq('user_id',session.user.id).eq('item_id',itemId);
 // Duplicate clicks must not count twice; self-correction is always available.
 if(r.error&&r.error.code!=='23505')return new Response(null,{status:503});
 const url=new URL('/teams/'+org+'/academy',req.url);
 url.searchParams.set('progress',action==='mark'?'read':'unread');
 return Response.redirect(url,303);
}
