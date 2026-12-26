import {ecoContext,ecoItem} from '../../../../../lib/eco/server';
import {sessionIcs} from '../../../../../lib/eco/ecosystem';
import {isUuid} from '../../../../../lib/workspace-sandbox';

/** Invitación .ics de una sesión de Academy Live visible para la persona. El enlace de reunión no viaja en el archivo. */
export async function GET(req:Request){
 const u=new URL(req.url),org=u.searchParams.get('organization_id')??'',id=u.searchParams.get('item_id')??'';
 if(!isUuid(org)||!isUuid(id))return new Response(null,{status:400});
 const c=await ecoContext(org);if(!c)return new Response(null,{status:404});
 const s=await ecoItem(c,id);
 if(!s||s.module_key!=='live'||s.state!=='published'||!s.starts_at||!s.duration_minutes)return new Response(null,{status:404});
 const app=process.env.NEXT_PUBLIC_APP_URL??u.origin;
 const body=sessionIcs({id:s.id,title:s.title,summary:s.summary,starts_at:s.starts_at,duration_minutes:s.duration_minutes,url:`${app}/teams/${org}/eco/live/${s.id}`});
 return new Response(body,{headers:{'content-type':'text/calendar; charset=utf-8','content-disposition':`attachment; filename="sesion-${s.id.slice(0,8)}.ics"`,'cache-control':'private, no-store'}});
}
