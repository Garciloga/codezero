import {liveAnnouncements} from '../../lib/announcements-server';
import AnnouncementBannerList from './announcement-banner-list';
/** Banners del Centro Global de Comunicados; solo para sesiones autenticadas. */
export default async function AnnouncementBanners(){
 const items=await liveAnnouncements();
 return items.length?<AnnouncementBannerList items={items.map(({id,kind,title,body,priority,mandatory})=>({id,kind,title,body,priority,mandatory}))}/>:null;
}
