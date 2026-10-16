/** Side-effect-free notification boundary helpers. No caller supplied HTML, URLs or tokens. */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const categories=new Set(['assignment','review','weekly','invitation','ticket','message','mentoring','news']);
const locales=new Set(['es','en','pt','fr']);
export const validNotificationOrganization=value=>typeof value==='string'&&uuid.test(value);
export const validNotificationCategory=value=>typeof value==='string'&&categories.has(value);
export const validNotificationLocale=value=>typeof value==='string'&&locales.has(value);
export function scheduledNotificationAt(value,now=Date.now()){
 if(value===undefined||value===null)return null;
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value))throw Error('INVALID_SCHEDULE');
 const timestamp=Date.parse(value);
 if(!Number.isFinite(timestamp)||new Date(timestamp).toISOString().slice(0,19)!==value.slice(0,19)
  ||timestamp<now-60_000||timestamp>now+30*86400_000)throw Error('INVALID_SCHEDULE');
 return new Date(Math.max(timestamp,now)).toISOString();
}
export function validateNotificationTemplate(subject,body){
 if(typeof subject!=='string'||typeof body!=='string')return null;
 const title=subject.trim(),message=body.trim();
 if(title.length<4||title.length>120||message.length<8||message.length>600)return null;
 if(/[\r\n\x00-\x1f\x7f<>]/.test(title)||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f<>]/.test(message))return null;
 if(/(?:https?:\/\/|www\.|\{\{|\}\}|javascript:|data:)/i.test(title+' '+message))return null;
 return {subject:title,body:message};
}
export function renderNotificationOverride(override,origin){
 const template=validateNotificationTemplate(override?.subject,override?.body);
 if(!template)throw Error('INVALID_TEMPLATE');
 const base=new URL(origin);
 if(!['http:','https:'].includes(base.protocol)||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('INVALID_ORIGIN');
 return {subject:'Garciloga · '+template.subject,text:template.body+'\n\n'+new URL('/notifications',base).href+'\n\n'+new URL('/notifications/email-settings',base).href};
}
export function canManageNotificationOrganization(membership,organization){
 return Boolean(membership?.active===true&&['owner','admin'].includes(membership?.role)&&organization?.active===true);
}
export function canDeliverNotificationOrganization(membership,organization){
 return Boolean(membership?.active===true&&organization?.active===true);
}
