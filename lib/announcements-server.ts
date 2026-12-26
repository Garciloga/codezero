import 'server-only';
import {createServerSupabase} from './supabase-server';
import type {Announcement} from './announcements-policy.mjs';
export type LiveAnnouncement=Pick<Announcement,'id'|'kind'|'title'|'body'|'priority'|'mandatory'|'organization_id'|'starts_at'|'expires_at'|'published_at'>;
/** Avisos vigentes para la sesión actual. Se leen con el cliente RLS del usuario; nunca falla la página. */
export async function liveAnnouncements():Promise<LiveAnnouncement[]>{
 try{
  const supabase=await createServerSupabase();
  const {data,error}=await supabase.rpc('announcements_for_me');
  if(error){console.error('ANNOUNCEMENTS_UNAVAILABLE');return [];}
  return (data??[]) as LiveAnnouncement[];
 }catch{return [];}
}
