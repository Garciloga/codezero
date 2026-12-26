// Only a random tab session and two booleans are accepted. No browsing paths,
// user-controlled times, keys, cursor positions or typed content are collected.
export type PresencePing={session:string;connected:boolean;active:boolean};
export const PRESENCE_EVENT='garciloga-presence-state';
export function validPresencePing(x:unknown):x is PresencePing{
 if(!x||typeof x!=='object'||Array.isArray(x))return false;
 const value=x as Record<string,unknown>;
 return Object.keys(value).length===3
   && typeof value.session==='string'
   && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.session)
   && typeof value.connected==='boolean' && typeof value.active==='boolean'
   && (!value.active||value.connected);
}
export function formatPresenceTime(total:number):string{
 const secs=Number.isFinite(total)?Math.max(0,Math.floor(total)):0;
 const hours=Math.floor(secs/3600),minutes=Math.floor((secs%3600)/60);
 return hours>0?`${hours} h ${String(minutes).padStart(2,'0')} min`:`${minutes} min`;
}
