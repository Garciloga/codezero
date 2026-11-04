import {createServerSupabase,getServerUser} from '../../lib/supabase-server';
import type {AnnouncementDisplay} from '../../lib/announcements';
import AnnouncementBanner from './announcement-banner';
/** Own session and RLS audience, never the privileged service client. */
export default async function AnnouncementSurface({locale}:{locale?:string}){
 if(process.env.GARCILOGA_ANNOUNCEMENTS_ENABLED!=='1')return null;
 const {data:{user}}=await getServerUser();if(!user)return null;
 const db=await createServerSupabase(),now=new Date().toISOString();
 const [announcements,receipts]=await Promise.all([
  db.from('platform_announcements').select('id,title,body,kind,priority,tone,dismissible').eq('state','published').lte('starts_at',now).or('ends_at.is.null,ends_at.gt.'+now).order('priority',{ascending:false}).order('starts_at',{ascending:false}).limit(50),
  db.from('announcement_receipts').select('announcement_id').eq('user_id',user.id).eq('dismissed',true),
 ]);
 if(announcements.error||receipts.error){console.error('ANNOUNCEMENTS_UNAVAILABLE');return <p role="status">Los comunicados no están disponibles temporalmente.</p>;}
 const hidden=new Set(receipts.data?.map(r=>r.announcement_id));
 const rows=(announcements.data??[]) as AnnouncementDisplay[];
 return <AnnouncementBanner locale={locale} announcements={rows.filter(a=>!a.dismissible||!hidden.has(a.id))}/>;
}
